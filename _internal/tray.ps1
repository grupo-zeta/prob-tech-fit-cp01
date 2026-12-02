param(
    [int]$Port = 8765,
    [string]$CaptureDir = '',
    [string]$BrowserProfile = ''
)

$ErrorActionPreference = 'SilentlyContinue'

$mutexCreated = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\CompassoTray_$Port", [ref]$mutexCreated)
if (-not $mutexCreated -and -not $CaptureDir) { return }

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Windows.Forms, System.Drawing
Add-Type -AssemblyName System.Net.Http

$baseUrl = "http://127.0.0.1:$Port"
$dataRoot = Join-Path $env:LOCALAPPDATA 'Compasso'
$posFile = Join-Path $dataRoot 'widget-pos.json'
$browserProfile = if ($BrowserProfile) { $BrowserProfile } else { Join-Path $dataRoot 'browser' }
$nativeDll = Join-Path $dataRoot 'CompassoHudNative_v3.dll'

$nativeCode = @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class CompassoHudNative {
    public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr hwnd, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr hwnd, StringBuilder cls, int count);
    [DllImport("user32.dll")] public static extern int GetWindowLongW(IntPtr hwnd, int nIndex);
    [DllImport("user32.dll")] public static extern int SetWindowLongW(IntPtr hwnd, int nIndex, int dwNewLong);
    [DllImport("user32.dll")] public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hwnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr hwnd, uint Msg, IntPtr wParam, IntPtr lParam);

    [ComImport]
    [Guid("56FDF342-FD6D-11d0-958A-006097C9A090")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ITaskbarList {
        void HrInit();
        void AddTab(IntPtr hwnd);
        void DeleteTab(IntPtr hwnd);
        void ActivateTab(IntPtr hwnd);
        void SetActiveAlt(IntPtr hwnd);
    }

    [ComImport]
    [Guid("56FDF344-FD6D-11d0-958A-006097C9A090")]
    private class TaskbarListClass {}

    private static ITaskbarList _taskbarList = null;
    private static bool _taskbarInitTried = false;
    private static HashSet<IntPtr> _strippedHwnds = new HashSet<IntPtr>();

    private static ITaskbarList GetTaskbarList() {
        if (_taskbarList != null) return _taskbarList;
        if (_taskbarInitTried) return null;
        _taskbarInitTried = true;
        try {
            var tb = (ITaskbarList)(new TaskbarListClass());
            tb.HrInit();
            _taskbarList = tb;
        } catch {
            _taskbarList = null;
        }
        return _taskbarList;
    }

    public static void DeleteTaskbarButton(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
        try {
            var tb = GetTaskbarList();
            if (tb != null) tb.DeleteTab(hwnd);
        } catch {}
    }

    public static void AddTaskbarButton(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
        try {
            var tb = GetTaskbarList();
            if (tb != null) tb.AddTab(hwnd);
        } catch {}
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct WINDOWPOS {
        public IntPtr hwnd;
        public IntPtr hwndInsertAfter;
        public int x;
        public int y;
        public int cx;
        public int cy;
        public uint flags;
    }

    public static bool KeepDesktopBottom = true;

    public static IntPtr DesktopBottomHook(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled) {
        if (KeepDesktopBottom && msg == 0x0046 && lParam != IntPtr.Zero) {
            var wp = (WINDOWPOS)Marshal.PtrToStructure(lParam, typeof(WINDOWPOS));
            wp.hwndInsertAfter = new IntPtr(1); // HWND_BOTTOM
            wp.flags = (wp.flags & ~0x0004u) | 0x0010u; // force Z-order bottom, no activate
            Marshal.StructureToPtr(wp, lParam, true);
        }
        return IntPtr.Zero;
    }

    public static void PinWidgetToDesktop(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
        int ex = GetWindowLongW(hwnd, -20);
        int desired = (ex | 0x00000080) & ~(0x00000008 | 0x00040000); // WS_EX_TOOLWINDOW, strip TOPMOST & APPWINDOW
        if (ex != desired) SetWindowLongW(hwnd, -20, desired);
        if (_strippedHwnds.Add(hwnd)) DeleteTaskbarButton(hwnd);
        SetWindowPos(hwnd, new IntPtr(1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    }

    public static void MakeToastNoActivate(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
        int ex = GetWindowLongW(hwnd, -20);
        int desired = (ex | 0x00000080 | 0x08000000) & ~0x00040000; // TOOLWINDOW + NOACTIVATE
        if (ex != desired) SetWindowLongW(hwnd, -20, desired);
        if (_strippedHwnds.Add(hwnd)) DeleteTaskbarButton(hwnd);
    }

    public struct HudWin {
        public IntPtr Hwnd;
        public string Title;
        public int ExStyle;
    }

    public static List<HudWin> FindCompassoHudWindows() {
        var list = new List<HudWin>();
        EnumWindows((h, l) => {
            var cls = new StringBuilder(64);
            GetClassNameW(h, cls, 64);
            if (!cls.ToString().StartsWith("Chrome_WidgetWin")) return true;
            var sb = new StringBuilder(512);
            GetWindowTextW(h, sb, 512);
            string title = sb.ToString();
            if (title == "Compasso \u2022 Widget" || title.StartsWith("Compasso \u2022 Widget | ") ||
                title == "Compasso \u2022 Painel" || title == "Compasso \u2022 Login") {
                list.Add(new HudWin { Hwnd = h, Title = title, ExStyle = GetWindowLongW(h, -20) });
            }
            return true;
        }, IntPtr.Zero);
        return list;
    }

    public static void HideBackgroundHud(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
        int ex = GetWindowLongW(hwnd, -20);
        int desired = (ex | 0x00080000 | 0x00000080 | 0x00000020 | 0x08000000) & ~0x00040000;
        bool needsTransition = (ex & 0x00000080) == 0 || (ex & 0x00040000) != 0 || (ex & 0x00080000) == 0;
        if (needsTransition) {
            ShowWindow(hwnd, 0); // SW_HIDE removes existing Windows taskbar entry cleanly
            SetWindowLongW(hwnd, -20, desired);
            SetLayeredWindowAttributes(hwnd, 0, 0, 0x2);
            SetWindowPos(hwnd, new IntPtr(1), 0, 0, 320, 240, 0x0010 | 0x0020);
            ShowWindow(hwnd, 4); // SW_SHOWNOACTIVATE keeps camera/MediaPipe running invisibly
            _strippedHwnds.Add(hwnd);
            DeleteTaskbarButton(hwnd);
        } else if (ex != desired) {
            SetWindowLongW(hwnd, -20, desired);
            SetLayeredWindowAttributes(hwnd, 0, 0, 0x2);
            SetWindowPos(hwnd, new IntPtr(1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010 | 0x0020);
            _strippedHwnds.Add(hwnd);
            DeleteTaskbarButton(hwnd);
        } else {
            SetLayeredWindowAttributes(hwnd, 0, 0, 0x2);
            if (_strippedHwnds.Add(hwnd)) DeleteTaskbarButton(hwnd);
        }
    }

    public static void RestoreForegroundHud(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero || !IsWindow(hwnd)) return;
        _strippedHwnds.Remove(hwnd);
        int ex = GetWindowLongW(hwnd, -20);
        int desired = (ex | 0x00040000) & ~(0x00000080 | 0x00000020 | 0x08000000 | 0x00080000);
        bool wasTool = (ex & 0x00000080) != 0;
        if (ex != desired) {
            if (wasTool) ShowWindow(hwnd, 0);
            SetWindowLongW(hwnd, -20, desired);
            SetWindowPos(hwnd, IntPtr.Zero, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0020 | 0x0040);
        }
        ShowWindow(hwnd, 9);
        AddTaskbarButton(hwnd);
        SetForegroundWindow(hwnd);
    }

    public static void CloseHud(IntPtr hwnd) {
        if (hwnd != IntPtr.Zero && IsWindow(hwnd)) {
            PostMessageW(hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero);
        }
    }
}
"@

if (Test-Path $nativeDll) {
    try { Add-Type -Path $nativeDll } catch { Add-Type -TypeDefinition $nativeCode }
} else {
    try {
        if (-not (Test-Path $dataRoot)) { New-Item -ItemType Directory -Path $dataRoot -Force | Out-Null }
        Add-Type -TypeDefinition $nativeCode -OutputAssembly $nativeDll
        Add-Type -Path $nativeDll
    } catch {
        Add-Type -TypeDefinition $nativeCode
    }
}

function U([string]$s) { [Regex]::Unescape($s) }

$http = New-Object System.Net.Http.HttpClient
$http.Timeout = [TimeSpan]::FromMilliseconds(450)

$script:lastToken = ''
$script:latestState = $null
$script:handsSession = $false
$script:userHidWidget = $false
$script:autoHidForPanel = $false
$script:isHovered = $false
$script:isClosing = $false
$script:hiddenHudHwnd = [IntPtr]::Zero
$script:seenBackend = $false
$script:failTicks = 0
$script:desktopOnly = $true
$script:lastSignalKey = ''
$script:toastBlockDomain = ''
$script:toastOpenPanel = $false
$script:sawPanelOrLogin = $false
$script:lastBgRespawnAt = [DateTime]::MinValue
$script:trayStartedAt = Get-Date

function Find-EdgeExe {
    $candidates = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}

function Invoke-CompassoPost([string]$Action, [string]$Body = '{}') {
    try {
        if (-not $script:lastToken) {
            $raw = $http.GetStringAsync("$baseUrl/api/state").GetAwaiter().GetResult()
            $st = $raw | ConvertFrom-Json
            if ($st.token) { $script:lastToken = $st.token }
        }
        if (-not $script:lastToken) { return $null }
        $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Post, "$baseUrl/api/$Action")
        $req.Headers.TryAddWithoutValidation('X-Compasso-Token', $script:lastToken) | Out-Null
        $req.Content = New-Object System.Net.Http.StringContent($Body, [Text.Encoding]::UTF8, 'application/json')
        $resp = $http.SendAsync($req).GetAwaiter().GetResult()
        $txt = $resp.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        if ($txt) { return ($txt | ConvertFrom-Json) }
    } catch {}
    return $null
}

# ==============================================================================
# WIDGET CIRCULAR TRANSLUCIDO ALBA (FIXO NA AREA DE TRABALHO, SEM QUADRO)
# ==============================================================================
[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="CompassoWidget" Width="264" Height="272"
        WindowStyle="None" AllowsTransparency="True" Background="{x:Null}"
        Topmost="False" ShowInTaskbar="False" ShowActivated="False" ResizeMode="NoResize">
  <Window.Resources>
    <Style x:Key="CircleIconBtn" TargetType="Button">
      <Setter Property="Width" Value="24"/>
      <Setter Property="Height" Value="24"/>
      <Setter Property="Foreground" Value="#F3E5CE"/>
      <Setter Property="FontSize" Value="10.5"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd" CornerRadius="12" Background="#CC162523" BorderBrush="#55EFD9B8" BorderThickness="1">
              <Border.Effect>
                <DropShadowEffect BlurRadius="8" ShadowDepth="1.5" Opacity="0.38" Color="Black"/>
              </Border.Effect>
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#E8FF9B57"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#FFFBF0DE"/>
                <Setter Property="Foreground" Value="#162523"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="CloseIconBtn" TargetType="Button">
      <Setter Property="Width" Value="24"/>
      <Setter Property="Height" Value="24"/>
      <Setter Property="Foreground" Value="#FCA5A5"/>
      <Setter Property="FontSize" Value="9.5"/>
      <Setter Property="FontWeight" Value="Bold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd" CornerRadius="12" Background="#CC20181C" BorderBrush="#55F87171" BorderThickness="1">
              <Border.Effect>
                <DropShadowEffect BlurRadius="8" ShadowDepth="1.5" Opacity="0.38" Color="Black"/>
              </Border.Effect>
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#EF4444"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#FCA5A5"/>
                <Setter Property="Foreground" Value="#FFFFFF"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="AppPillBtn" TargetType="Button">
      <Setter Property="Foreground" Value="#F3E7D4"/>
      <Setter Property="FontSize" Value="9.3"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Padding" Value="7,3.5"/>
      <Setter Property="Margin" Value="2,0"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd" CornerRadius="10" Background="#20EFD9B8" BorderBrush="#38EFD9B8" BorderThickness="0.8" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#FBF0DE"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#FBF0DE"/>
                <Setter Property="Foreground" Value="#162523"/>
              </Trigger>
              <Trigger Property="IsEnabled" Value="False">
                <Setter Property="Opacity" Value="0.38"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="DockPillBtn" TargetType="Button">
      <Setter Property="Foreground" Value="#D6D3CD"/>
      <Setter Property="FontSize" Value="9"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Padding" Value="6,3"/>
      <Setter Property="Margin" Value="1,0"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd" CornerRadius="9" Background="Transparent" Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#28EFD9B8"/>
                <Setter Property="Foreground" Value="#FFFDF8"/>
              </Trigger>
              <Trigger Property="IsEnabled" Value="False">
                <Setter Property="Opacity" Value="0.38"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>

  <Canvas x:Name="WidgetRoot" Width="264" Height="272" Opacity="0.60">
    <Border x:Name="HoverBridge" Canvas.Left="2" Canvas.Top="2" Width="260" Height="268" CornerRadius="22"
            Background="#01000000" Visibility="Collapsed"/>

    <!-- MOSTRADOR CIRCULAR ALBA (SEM QUADRO EXTERNO, TRANSLUCIDO) -->
    <Grid x:Name="DialShell" Canvas.Left="62" Canvas.Top="8" Width="140" Height="140" Cursor="SizeAll">
      <Grid.Effect>
        <DropShadowEffect BlurRadius="14" ShadowDepth="2.5" Opacity="0.34" Color="Black"/>
      </Grid.Effect>

      <Ellipse Stroke="#8CEFD9B8" StrokeThickness="1.3">
        <Ellipse.Fill>
          <LinearGradientBrush StartPoint="0,0" EndPoint="1,1">
            <GradientStop Color="#A82D4742" Offset="0"/>
            <GradientStop Color="#B8192A28" Offset="0.52"/>
            <GradientStop Color="#C40E1918" Offset="1"/>
          </LinearGradientBrush>
        </Ellipse.Fill>
      </Ellipse>

      <Ellipse Margin="5" Stroke="#55EFD9B8" StrokeThickness="0.8">
        <Ellipse.Fill>
          <RadialGradientBrush Center="0.5,0.38" GradientOrigin="0.5,0.38" RadiusX="0.65" RadiusY="0.65">
            <GradientStop Color="#A8243A37" Offset="0"/>
            <GradientStop Color="#B6142321" Offset="0.68"/>
            <GradientStop Color="#C60B1413" Offset="1"/>
          </RadialGradientBrush>
        </Ellipse.Fill>
      </Ellipse>

      <Ellipse Margin="8.5" Stroke="#1EEFD9B8" StrokeThickness="1.4" Fill="Transparent"/>
      <Path x:Name="ProgressArc" Stroke="#EFD9B8" StrokeThickness="2.1" StrokeStartLineCap="Round" StrokeEndLineCap="Round"/>
      <Canvas x:Name="TicksCanvas" Width="140" Height="140"/>

      <Path Data="M 19,52 A 57,50 0 0 1 121,52 A 62,38 0 0 0 19,52 Z" Opacity="0.16" IsHitTestVisible="False">
        <Path.Fill>
          <LinearGradientBrush StartPoint="0.5,0" EndPoint="0.5,1">
            <GradientStop Color="#FFFFF5E6" Offset="0"/>
            <GradientStop Color="#00FFF5E6" Offset="1"/>
          </LinearGradientBrush>
        </Path.Fill>
      </Path>

      <TextBlock Text="12" Foreground="#F4ECE0" FontSize="10" FontWeight="SemiBold" HorizontalAlignment="Center" VerticalAlignment="Top" Margin="0,14,0,0" IsHitTestVisible="False"/>
      <TextBlock Text="6" Foreground="#F4ECE0" FontSize="10" FontWeight="SemiBold" HorizontalAlignment="Center" VerticalAlignment="Bottom" Margin="0,0,0,13" IsHitTestVisible="False"/>
      <TextBlock Text="9" Foreground="#F4ECE0" FontSize="10" FontWeight="SemiBold" HorizontalAlignment="Left" VerticalAlignment="Center" Margin="15,0,0,0" IsHitTestVisible="False"/>
      <TextBlock Text="3" Foreground="#F4ECE0" FontSize="10" FontWeight="SemiBold" HorizontalAlignment="Right" VerticalAlignment="Center" Margin="0,0,15,0" IsHitTestVisible="False"/>

      <StackPanel HorizontalAlignment="Center" VerticalAlignment="Top" Margin="0,31,0,0" IsHitTestVisible="False">
        <Grid Width="12" Height="12" HorizontalAlignment="Center" Margin="0,0,0,1">
          <Ellipse Stroke="#EFD9B8" StrokeThickness="1.0" Opacity="0.82"/>
          <Ellipse Margin="1.3" Stroke="#FF9B57" StrokeThickness="1.0" RenderTransformOrigin="0.5,0.5">
            <Ellipse.RenderTransform><RotateTransform Angle="-32"/></Ellipse.RenderTransform>
          </Ellipse>
          <Ellipse Width="2.5" Height="2.5" Fill="#FFD4A5"/>
        </Grid>
        <TextBlock HorizontalAlignment="Center" FontSize="8.2" FontWeight="SemiBold">
          <Run Text="compasso" Foreground="#FBF4E8"/><Run Text="." Foreground="#FF9B57"/>
        </TextBlock>
        <TextBlock x:Name="DialSubMode" Text="HORA LOCAL" Foreground="#B5C4BE" FontSize="5.4" FontWeight="SemiBold" HorizontalAlignment="Center"/>
      </StackPanel>

      <StackPanel HorizontalAlignment="Center" VerticalAlignment="Bottom" Margin="0,0,0,26" IsHitTestVisible="False">
        <TextBlock x:Name="DialDigital" Text="--:--" Foreground="#EFE6D8" FontFamily="Consolas, Segoe UI" FontSize="9" FontWeight="SemiBold" HorizontalAlignment="Center"/>
        <TextBlock x:Name="DialStatus" Text="IA ATIVA" Foreground="#8FD1B5" FontFamily="Consolas, Segoe UI" FontSize="5.8" FontWeight="Bold" HorizontalAlignment="Center"/>
      </StackPanel>

      <Line x:Name="HourHand" X1="70" Y1="75" X2="70" Y2="40" Stroke="#FBF4E8" StrokeThickness="3" StrokeStartLineCap="Round" StrokeEndLineCap="Round" IsHitTestVisible="False">
        <Line.RenderTransform><RotateTransform x:Name="HourRot" CenterX="70" CenterY="70" Angle="0"/></Line.RenderTransform>
      </Line>
      <Line x:Name="MinHand" X1="70" Y1="78" X2="70" Y2="28" Stroke="#EFD9B8" StrokeThickness="2.1" StrokeStartLineCap="Round" StrokeEndLineCap="Round" IsHitTestVisible="False">
        <Line.RenderTransform><RotateTransform x:Name="MinRot" CenterX="70" CenterY="70" Angle="0"/></Line.RenderTransform>
      </Line>
      <Line x:Name="SecHand" X1="70" Y1="82" X2="70" Y2="21" Stroke="#FF9B57" StrokeThickness="1.2" StrokeStartLineCap="Round" StrokeEndLineCap="Round" IsHitTestVisible="False">
        <Line.RenderTransform><RotateTransform x:Name="SecRot" CenterX="70" CenterY="70" Angle="0"/></Line.RenderTransform>
      </Line>

      <Ellipse Width="7.5" Height="7.5" Fill="#1B2E2B" Stroke="#EFD9B8" StrokeThickness="1.2" HorizontalAlignment="Center" VerticalAlignment="Center" IsHitTestVisible="False"/>
      <Ellipse Width="3.2" Height="3.2" Fill="#FF9B57" HorizontalAlignment="Center" VerticalAlignment="Center" IsHitTestVisible="False"/>
    </Grid>

    <!-- OPCOES DA APLICACAO REVELADAS SUAVEMENTE AO PASSAR O MOUSE -->
    <Canvas x:Name="HoverControls" Width="264" Height="272" Opacity="0" IsHitTestVisible="False">
      <Button x:Name="BtnHideWidget" Canvas.Left="206" Canvas.Top="18" Style="{StaticResource CloseIconBtn}" Content="&#x2715;" ToolTip="Ocultar rel&#x00F3;gio (continua na bandeja)"/>
      <Button x:Name="BtnOpenPanel" Canvas.Left="216" Canvas.Top="60" Style="{StaticResource CircleIconBtn}" Content="&#x2197;" ToolTip="Abrir Painel Completo"/>
      <Button x:Name="BtnToggleHands" Canvas.Left="208" Canvas.Top="104" Style="{StaticResource CircleIconBtn}" Content="&#x21C4;" ToolTip="Alternar ponteiros: Hora Local / Sess&#x00E3;o"/>

      <StackPanel Canvas.Left="4" Canvas.Top="154" Width="256" HorizontalAlignment="Center">
        <Border HorizontalAlignment="Center" CornerRadius="10" Background="#CC12201E" BorderBrush="#40EFD9B8" BorderThickness="0.9" Padding="9,3" Margin="0,0,0,5">
          <StackPanel Orientation="Horizontal" HorizontalAlignment="Center">
            <Ellipse x:Name="WhisperDot" Width="6" Height="6" Fill="#8FD1B5" VerticalAlignment="Center" Margin="0,0,6,0"/>
            <TextBlock x:Name="HoverWhisper" Text="Autom&#x00E1;tico &#x00B7; gerando feedback" Foreground="#F4ECE0" FontSize="9.3" FontWeight="SemiBold"/>
          </StackPanel>
        </Border>

        <!-- Linha 1: Funcoes principais do Compasso em 1 clique -->
        <Border HorizontalAlignment="Center" CornerRadius="13" Background="#D812201E" BorderBrush="#48EFD9B8" BorderThickness="1" Padding="4,3.5" Margin="0,0,0,4">
          <Border.Effect>
            <DropShadowEffect BlurRadius="10" ShadowDepth="2" Opacity="0.38" Color="Black"/>
          </Border.Effect>
          <StackPanel Orientation="Horizontal" HorizontalAlignment="Center">
            <Button x:Name="BtnOpenMentor" Style="{StaticResource AppPillBtn}" Content="&#x2726; Mentor" ToolTip="Abrir Mentor Cient&#x00ED;fico e micro-pr&#x00E1;ticas"/>
            <Button x:Name="BtnOpenVoice" Style="{StaticResource AppPillBtn}" Content="Voz" ToolTip="Abrir comandos de voz e di&#x00E1;logo local"/>
            <Button x:Name="BtnOpenBreathe" Style="{StaticResource AppPillBtn}" Content="Respirar" ToolTip="Iniciar pausa guiada de respira&#x00E7;&#x00E3;o (1 min)"/>
            <Button x:Name="BtnOpenReport" Style="{StaticResource AppPillBtn}" Content="Relat&#x00F3;rio" ToolTip="Abrir Desempenho, Narrativa e PDF"/>
          </StackPanel>
        </Border>

        <!-- Linha 2: Controle rapido da sessao e painel -->
        <Border HorizontalAlignment="Center" CornerRadius="12" Background="#D612201E" BorderBrush="#35EFD9B8" BorderThickness="0.9" Padding="4,2">
          <StackPanel Orientation="Horizontal" HorizontalAlignment="Center">
            <Button x:Name="BtnOpenPanelDock" Style="{StaticResource DockPillBtn}" Content="Painel"/>
            <Button x:Name="BtnTogglePause" Style="{StaticResource DockPillBtn}" Content="Pausar"/>
            <Button x:Name="BtnFinish" Style="{StaticResource DockPillBtn}" Content="Salvar"/>
            <Button x:Name="BtnCancel" Style="{StaticResource DockPillBtn}" Content="Descartar" Foreground="#FCA5A5"/>
            <Button x:Name="BtnShutdown" Style="{StaticResource DockPillBtn}" Content="Sair" Foreground="#FDA4AF" ToolTip="Encerrar Compasso completamente"/>
          </StackPanel>
        </Border>
      </StackPanel>
    </Canvas>
  </Canvas>
</Window>
"@

# ==============================================================================
# TOAST DISCRETO TEMPORARIO (ANTI-SMARTPHONE / BLOQUEIO DE ABA / DICAS DO PARCEIRO)
# ==============================================================================
[xml]$toastXaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="CompassoToast" Width="314" SizeToContent="Height"
        WindowStyle="None" AllowsTransparency="True" Background="{x:Null}"
        Topmost="True" ShowInTaskbar="False" ShowActivated="False" ResizeMode="NoResize">
  <Border x:Name="ToastBorder" Margin="8" CornerRadius="12" Background="#EB141923" BorderBrush="#48F97316" BorderThickness="1" Padding="12,10">
    <Border.Effect>
      <DropShadowEffect BlurRadius="14" ShadowDepth="4" Opacity="0.48" Color="Black"/>
    </Border.Effect>
    <StackPanel>
      <DockPanel LastChildFill="True" Margin="0,0,0,4">
        <Button x:Name="ToastCloseBtn" DockPanel.Dock="Right" Content="&#x2715;" Width="20" Height="20"
                Background="Transparent" BorderThickness="0" Foreground="#94A3B8" FontSize="10" Cursor="Hand"/>
        <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
          <Ellipse x:Name="ToastDot" Width="7" Height="7" Fill="#F97316" Margin="0,0,7,0"/>
          <TextBlock x:Name="ToastTitle" Text="Parceiro Compasso" Foreground="#F3F4F6" FontSize="11.5" FontWeight="SemiBold"/>
        </StackPanel>
      </DockPanel>
      <TextBlock x:Name="ToastBody" Text="" Foreground="#CBD5E1" FontSize="10.8" TextWrapping="Wrap" LineHeight="15.5" Margin="0,0,0,8"/>
      <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
        <Button x:Name="ToastSecondaryBtn" Content="Agora n&#x00E3;o" Padding="9,4" Margin="0,0,6,0"
                Background="#22FFFFFF" Foreground="#E5E7EB" BorderThickness="0" FontSize="10.5" Cursor="Hand"/>
        <Button x:Name="ToastPrimaryBtn" Content="Bloquear aba" Padding="10,4"
                Background="#F97316" Foreground="#FFFFFF" BorderThickness="0" FontSize="10.5" FontWeight="SemiBold" Cursor="Hand"/>
      </StackPanel>
    </StackPanel>
  </Border>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$win = [Windows.Markup.XamlReader]::Load($reader)

$toastReader = New-Object System.Xml.XmlNodeReader $toastXaml
$toastWin = [Windows.Markup.XamlReader]::Load($toastReader)
$ToastBorder       = $toastWin.FindName('ToastBorder')
$ToastTitle        = $toastWin.FindName('ToastTitle')
$ToastBody         = $toastWin.FindName('ToastBody')
$ToastDot          = $toastWin.FindName('ToastDot')
$ToastPrimaryBtn   = $toastWin.FindName('ToastPrimaryBtn')
$ToastSecondaryBtn = $toastWin.FindName('ToastSecondaryBtn')
$ToastCloseBtn     = $toastWin.FindName('ToastCloseBtn')

$toastWin.Add_SourceInitialized({
    $ih = (New-Object System.Windows.Interop.WindowInteropHelper $toastWin).Handle
    [CompassoHudNative]::MakeToastNoActivate($ih)
})

$toastHideTimer = New-Object System.Windows.Threading.DispatcherTimer
$toastHideTimer.Add_Tick({
    $toastHideTimer.Stop()
    $toastWin.Hide()
})

function Show-PartnerToast([string]$kind, [string]$arg1 = '', [string]$arg2 = '') {
    $toastHideTimer.Stop()
    $bc = [System.Windows.Media.BrushConverter]::new()
    if ($kind -eq 'PHONE') {
        $script:toastBlockDomain = ''
        $script:toastOpenPanel = $false
        $ToastTitle.Text = 'Anti-smartphone ativo'
        $ToastBody.Text = (U 'Olhar abaixo da tela (>7s sem digitar) detectado. Retome o foco no monitor quando puder.')
        $ToastDot.Fill = $bc.ConvertFromString('#F97316')
        $ToastBorder.BorderBrush = $bc.ConvertFromString('#48F97316')
        $ToastPrimaryBtn.Content = 'Entendi'
        $ToastSecondaryBtn.Visibility = [System.Windows.Visibility]::Collapsed
        $toastHideTimer.Interval = [TimeSpan]::FromSeconds(7)
    } elseif ($kind -eq 'TIP') {
        $script:toastBlockDomain = ''
        $script:toastOpenPanel = $true
        $tagTxt = if ($arg1) { $arg1.Trim() } else { 'Parceiro IA' }
        $ToastTitle.Text = (U "Compasso \u00B7 $tagTxt")
        $ToastBody.Text = $arg2
        $accentHex = '#38BDF8'
        $borderHex = '#4838BDF8'
        if ($tagTxt -match 'JOGO|HOBBY|PAUSA|ENERGIA|POSITIVO') {
            $accentHex = '#10B981'; $borderHex = '#4810B981'
        } elseif ($tagTxt -match 'BEM-ESTAR|EMO|TENS|SA.DE') {
            $accentHex = '#60A5FA'; $borderHex = '#4860A5FA'
        } elseif ($tagTxt -match 'PREDITIV|LIMIAR|DISTRA|TRAVAMENTO|ATEN') {
            $accentHex = '#F97316'; $borderHex = '#48F97316'
        }
        $ToastDot.Fill = $bc.ConvertFromString($accentHex)
        $ToastBorder.BorderBrush = $bc.ConvertFromString($borderHex)
        $ToastPrimaryBtn.Content = 'Ver no painel'
        $ToastSecondaryBtn.Visibility = [System.Windows.Visibility]::Collapsed
        $toastHideTimer.Interval = [TimeSpan]::FromSeconds(9)
    } else {
        $script:toastBlockDomain = $arg1
        $script:toastOpenPanel = $false
        $ToastTitle.Text = 'Parceiro IA'
        $ToastBody.Text = (U "Notei que $arg1 est\u00E1 interrompendo seu foco agora. Deseja bloquear esta aba?")
        $ToastDot.Fill = $bc.ConvertFromString('#10B981')
        $ToastBorder.BorderBrush = $bc.ConvertFromString('#4810B981')
        $ToastPrimaryBtn.Content = 'Bloquear aba'
        $ToastSecondaryBtn.Content = (U 'Agora n\u00E3o')
        $ToastSecondaryBtn.Visibility = [System.Windows.Visibility]::Visible
        $toastHideTimer.Interval = [TimeSpan]::FromSeconds(14)
    }
    $wa = [System.Windows.SystemParameters]::WorkArea
    $toastWin.Left = [Math]::Max($wa.Left + 10, $wa.Right - 324)
    $toastWin.Top = [Math]::Max($wa.Top + 10, $wa.Bottom - 148)
    $toastWin.Show()
    $toastWin.UpdateLayout()
    $h = if ($toastWin.ActualHeight -gt 60) { $toastWin.ActualHeight } else { 132 }
    $toastWin.Top = [Math]::Max($wa.Top + 10, $wa.Bottom - $h - 10)
    $toastHideTimer.Start()
}

$ToastCloseBtn.Add_Click({ $toastHideTimer.Stop(); $toastWin.Hide() })
$ToastSecondaryBtn.Add_Click({ $toastHideTimer.Stop(); $toastWin.Hide() })
$ToastPrimaryBtn.Add_Click({
    $toastHideTimer.Stop()
    $toastWin.Hide()
    if ($script:toastBlockDomain) {
        $dom = [Uri]::EscapeDataString($script:toastBlockDomain)
        $script:toastBlockDomain = ''
        Open-FullPanel $dom
    } elseif ($script:toastOpenPanel) {
        $script:toastOpenPanel = $false
        Open-FullPanel
    }
})

# Fixa CompassoWidget exclusivamente na camada da area de trabalho (HWND_BOTTOM)
$win.Add_SourceInitialized({
    $ih = (New-Object System.Windows.Interop.WindowInteropHelper $win).Handle
    $src = [System.Windows.Interop.HwndSource]::FromHwnd($ih)
    if ($src) {
        $hook = [System.Windows.Interop.HwndSourceHook]{
            param($hwnd, $msg, $wParam, $lParam, [ref]$handled)
            return [CompassoHudNative]::DesktopBottomHook($hwnd, $msg, $wParam, $lParam, [ref]$handled)
        }
        $src.AddHook($hook)
    }
    if ($script:desktopOnly) {
        [CompassoHudNative]::KeepDesktopBottom = $true
        [CompassoHudNative]::PinWidgetToDesktop($ih)
    }
})

$WidgetRoot    = $win.FindName('WidgetRoot')
$HoverBridge   = $win.FindName('HoverBridge')
$DialShell     = $win.FindName('DialShell')
$TicksCanvas   = $win.FindName('TicksCanvas')
$ProgressArc   = $win.FindName('ProgressArc')
$HourRot       = $win.FindName('HourRot')
$MinRot        = $win.FindName('MinRot')
$SecRot        = $win.FindName('SecRot')
$DialSubMode   = $win.FindName('DialSubMode')
$DialDigital   = $win.FindName('DialDigital')
$DialStatus    = $win.FindName('DialStatus')
$HoverControls = $win.FindName('HoverControls')
$WhisperDot    = $win.FindName('WhisperDot')
$HoverWhisper  = $win.FindName('HoverWhisper')
$BtnHideWidget   = $win.FindName('BtnHideWidget')
$BtnOpenPanel    = $win.FindName('BtnOpenPanel')
$BtnToggleHands  = $win.FindName('BtnToggleHands')
$BtnOpenMentor   = $win.FindName('BtnOpenMentor')
$BtnOpenVoice    = $win.FindName('BtnOpenVoice')
$BtnOpenBreathe  = $win.FindName('BtnOpenBreathe')
$BtnOpenReport   = $win.FindName('BtnOpenReport')
$BtnOpenPanelDock= $win.FindName('BtnOpenPanelDock')
$BtnTogglePause  = $win.FindName('BtnTogglePause')
$BtnFinish       = $win.FindName('BtnFinish')
$BtnCancel       = $win.FindName('BtnCancel')
$BtnShutdown     = $win.FindName('BtnShutdown')

# Desenha os 60 marcadores proporcionais ao mostrador de 140x140 (estetica Alba)
for ($i = 0; $i -lt 60; $i++) {
    if ($i % 15 -eq 0) { continue }
    $isHour = ($i % 5 -eq 0)
    $ang = ($i * 6 - 90) * [Math]::PI / 180.0
    $rOut = 57.5
    $rIn = if ($isHour) { 51.5 } else { 54.8 }
    $ln = New-Object System.Windows.Shapes.Line
    $ln.X1 = 70.0 + $rIn * [Math]::Cos($ang)
    $ln.Y1 = 70.0 + $rIn * [Math]::Sin($ang)
    $ln.X2 = 70.0 + $rOut * [Math]::Cos($ang)
    $ln.Y2 = 70.0 + $rOut * [Math]::Sin($ang)
    $ln.Stroke = if ($isHour) { [System.Windows.Media.BrushConverter]::new().ConvertFromString('#D8EFD9B8') } else { [System.Windows.Media.BrushConverter]::new().ConvertFromString('#55D6CDBF') }
    $ln.StrokeThickness = if ($isHour) { 1.35 } else { 0.85 }
    $ln.StrokeStartLineCap = [System.Windows.Media.PenLineCap]::Round
    $ln.StrokeEndLineCap = [System.Windows.Media.PenLineCap]::Round
    $ln.IsHitTestVisible = $false
    $TicksCanvas.Children.Add($ln) | Out-Null
}

function Set-ProgressArc([double]$ratio) {
    $r = [Math]::Max(0.0, [Math]::Min(0.999, $ratio))
    if ($r -le 0.005) { $ProgressArc.Data = $null; return }
    $rad = 60.0
    $cx = 70.0; $cy = 70.0
    $sx = $cx; $sy = $cy - $rad
    $angleRad = ($r * 360.0 - 90.0) * [Math]::PI / 180.0
    $ex = $cx + $rad * [Math]::Cos($angleRad)
    $ey = $cy + $rad * [Math]::Sin($angleRad)
    $large = if ($r -gt 0.5) { 1 } else { 0 }
    $inv = [System.Globalization.CultureInfo]::InvariantCulture
    $geomStr = [string]::Format($inv, "M {0:F2},{1:F2} A {2:F2},{2:F2} 0 {3} 1 {4:F2},{5:F2}", $sx, $sy, $rad, $large, $ex, $ey)
    $ProgressArc.Data = [System.Windows.Media.Geometry]::Parse($geomStr)
}

function Reset-WidgetTopRight {
    $wa = [System.Windows.SystemParameters]::WorkArea
    $win.Left = [Math]::Max($wa.Left + 8, $wa.Right - 274)
    $win.Top  = [Math]::Max($wa.Top + 8,  $wa.Top + 14)
    Save-WidgetPos
}

function Load-WidgetPos {
    $wa = [System.Windows.SystemParameters]::WorkArea
    $defLeft = [Math]::Max($wa.Left + 8, $wa.Right - 274)
    $defTop  = [Math]::Max($wa.Top + 8,  $wa.Top + 14)
    if (Test-Path $posFile) {
        try {
            $p = Get-Content $posFile -Raw | ConvertFrom-Json
            if ($null -ne $p.left -and $null -ne $p.top) {
                $l = [Math]::Min([Math]::Max($wa.Left - 10, [double]$p.left), $wa.Right - 210)
                $t = [Math]::Min([Math]::Max($wa.Top + 4,   [double]$p.top),  $wa.Bottom - 180)
                $win.Left = $l; $win.Top = $t; return
            }
        } catch {}
    }
    $win.Left = $defLeft; $win.Top = $defTop
}

function Save-WidgetPos {
    try {
        if (-not (Test-Path $dataRoot)) { New-Item -ItemType Directory -Path $dataRoot -Force | Out-Null }
        @{ left = [Math]::Round($win.Left); top = [Math]::Round($win.Top) } | ConvertTo-Json -Compress | Set-Content $posFile -Encoding UTF8
    } catch {}
}

$hoverLeaveTimer = New-Object System.Windows.Threading.DispatcherTimer
$hoverLeaveTimer.Interval = [TimeSpan]::FromMilliseconds(160)

function Set-HoverState([bool]$on) {
    if ($script:isHovered -eq $on) { return }
    $script:isHovered = $on
    $HoverBridge.Visibility = if ($on) { [System.Windows.Visibility]::Visible } else { [System.Windows.Visibility]::Collapsed }
    $HoverControls.IsHitTestVisible = $on
    $dur = [System.Windows.Duration]::new([TimeSpan]::FromMilliseconds(160))
    $animRoot = New-Object System.Windows.Media.Animation.DoubleAnimation($(if ($on) { 0.96 } else { 0.60 }), $dur)
    $animCtrl = New-Object System.Windows.Media.Animation.DoubleAnimation($(if ($on) { 1.0 } else { 0.0 }), $dur)
    $WidgetRoot.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $animRoot)
    $HoverControls.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $animCtrl)
}

$hoverLeaveTimer.Add_Tick({
    $hoverLeaveTimer.Stop()
    if (-not $WidgetRoot.IsMouseOver) { Set-HoverState $false }
})

$WidgetRoot.Add_MouseEnter({
    $hoverLeaveTimer.Stop()
    Set-HoverState $true
})
$WidgetRoot.Add_MouseLeave({
    $hoverLeaveTimer.Stop()
    $hoverLeaveTimer.Start()
})

$DialShell.Add_MouseLeftButtonDown({
    if ($_.ClickCount -ge 2) {
        $script:handsSession = -not $script:handsSession
        Update-ClockDisplay
        $_.Handled = $true
        return
    }
    try {
        $win.DragMove()
        Save-WidgetPos
        if ($script:desktopOnly) {
            $ih = (New-Object System.Windows.Interop.WindowInteropHelper $win).Handle
            [CompassoHudNative]::PinWidgetToDesktop($ih)
        }
    } catch {}
})

function Update-ClockDisplay {
    $now = Get-Date
    $st = $script:latestState
    $active = $null -ne $st -and $null -ne $st.active
    $paused = $null -ne $st -and [bool]$st.paused
    $elapsed = if ($null -ne $st -and $null -ne $st.elapsed) { [double]$st.elapsed } else { 0.0 }
    $goal = if ($active -and $null -ne $st.active.goal) { [double]$st.active.goal } else { 0.0 }

    if ($script:handsSession) {
        $sec = $elapsed % 60.0
        $min = ($elapsed / 60.0) % 60.0
        $hr  = ($elapsed / 3600.0) % 12.0
        $SecRot.Angle = $sec * 6.0
        $MinRot.Angle = $min * 6.0
        $HourRot.Angle = $hr * 30.0
        $DialSubMode.Text = (U 'DURA\u00C7\u00C3O')
        $ts = [TimeSpan]::FromSeconds([Math]::Floor($elapsed))
        $DialDigital.Text = '{0:D2}:{1:D2}:{2:D2}' -f [int]$ts.TotalHours, $ts.Minutes, $ts.Seconds
    } else {
        $sec = $now.Second + ($now.Millisecond / 1000.0)
        $min = $now.Minute + ($sec / 60.0)
        $hr  = ($now.Hour % 12) + ($min / 60.0)
        $SecRot.Angle = $sec * 6.0
        $MinRot.Angle = $min * 6.0
        $HourRot.Angle = $hr * 30.0
        $DialSubMode.Text = 'HORA LOCAL'
        $DialDigital.Text = $now.ToString('HH:mm')
    }

    $bc = [System.Windows.Media.BrushConverter]::new()
    if (-not $active) {
        $DialStatus.Text = 'AGUARDANDO'
        $DialStatus.Foreground = $bc.ConvertFromString('#94A3B8')
        $BtnTogglePause.Content = 'Ativar'
        $BtnFinish.IsEnabled = $false
        $BtnCancel.IsEnabled = $false
        $HoverWhisper.Text = (U 'Pronto \u00B7 passe o mouse')
        $WhisperDot.Fill = $bc.ConvertFromString('#94A3B8')
        Set-ProgressArc 0.0
    } elseif ($paused) {
        $DialStatus.Text = 'PAUSADA'
        $DialStatus.Foreground = $bc.ConvertFromString('#94A3B8')
        $BtnTogglePause.Content = 'Retomar'
        $BtnFinish.IsEnabled = $true
        $BtnCancel.IsEnabled = $true
        $HoverWhisper.Text = 'Monitoramento pausado'
        $WhisperDot.Fill = $bc.ConvertFromString('#F59E0B')
        $ratio = if ($goal -gt 0) { $elapsed / ($goal * 60.0) } else { (($elapsed / 60.0) % 60.0) / 60.0 }
        Set-ProgressArc $ratio
    } else {
        $DialStatus.Text = 'IA ATIVA'
        $DialStatus.Foreground = $bc.ConvertFromString('#FB923C')
        $BtnTogglePause.Content = 'Pausar'
        $BtnFinish.IsEnabled = $true
        $BtnCancel.IsEnabled = $true
        $appName = if ($st.live -and $st.live.app) { [string]$st.live.app } else { '' }
        $isSelf = (-not $appName) -or ($appName -match '^(msedge|chrome|brave|compasso|powershell|Windows / protegido)$')
        if ($st.live -and [double]$st.live.idle -ge 60) {
            $HoverWhisper.Text = 'Ausente do computador'
            $WhisperDot.Fill = $bc.ConvertFromString('#94A3B8')
        } elseif ($isSelf) {
            $HoverWhisper.Text = (U 'Observa\u00E7\u00E3o silenciosa')
            $WhisperDot.Fill = $bc.ConvertFromString('#10B981')
        } else {
            $shortApp = if ($appName.Length -gt 18) { $appName.Substring(0, 16) + '...' } else { $appName }
            $HoverWhisper.Text = (U "Em ritmo \u00B7 $shortApp")
            $WhisperDot.Fill = $bc.ConvertFromString('#10B981')
        }
        $ratio = if ($goal -gt 0) { $elapsed / ($goal * 60.0) } else { [Math]::Max(0.10, (($elapsed / 60.0) % 60.0) / 60.0) }
        Set-ProgressArc $ratio
    }
}

# Bandeja do Sistema (NotifyIcon)
$tray = New-Object System.Windows.Forms.NotifyIcon
$icoPath = Join-Path $PSScriptRoot 'compasso.ico'
if (Test-Path $icoPath) { $tray.Icon = New-Object System.Drawing.Icon $icoPath }
else { $tray.Icon = [System.Drawing.SystemIcons]::Application }
$tray.Text = 'Compasso'
$tray.Visible = (-not $CaptureDir)

$ctxMenu = New-Object System.Windows.Forms.ContextMenuStrip
$trayToggleWidgetItem = $ctxMenu.Items.Add((U 'Tirar Rel\u00F3gio da Tela'))
$trayOpenPanelItem = $ctxMenu.Items.Add('Abrir Painel Completo')
$trayDesktopModeItem = $ctxMenu.Items.Add((U 'Fixo apenas na \u00C1rea de Trabalho'))
$trayDesktopModeItem.Checked = $true
$trayPauseItem = $ctxMenu.Items.Add('Pausar / Retomar')
$ctxMenu.Items.Add('-') | Out-Null
$trayExitItem = $ctxMenu.Items.Add('Encerrar Compasso')
$tray.ContextMenuStrip = $ctxMenu

function Sync-TrayLabel {
    if ($win.IsVisible) { $trayToggleWidgetItem.Text = (U 'Tirar Rel\u00F3gio da Tela') }
    else { $trayToggleWidgetItem.Text = (U 'Mostrar Rel\u00F3gio Flutuante') }
    $trayDesktopModeItem.Checked = $script:desktopOnly
}

function Set-DesktopOnlyMode([bool]$onlyDesktop) {
    $script:desktopOnly = $onlyDesktop
    [CompassoHudNative]::KeepDesktopBottom = $onlyDesktop
    $win.Topmost = (-not $onlyDesktop)
    if ($onlyDesktop) {
        $ih = (New-Object System.Windows.Interop.WindowInteropHelper $win).Handle
        [CompassoHudNative]::PinWidgetToDesktop($ih)
    }
    Sync-TrayLabel
}

function Hide-WidgetToTray([bool]$manual = $true) {
    if ($manual) { $script:userHidWidget = $true }
    Set-HoverState $false
    $win.Hide()
    Sync-TrayLabel
}

function Show-FloatingWidget {
    $script:userHidWidget = $false
    $script:autoHidForPanel = $false
    if (-not $win.IsVisible) { $win.Show() }
    if ($script:desktopOnly) {
        $ih = (New-Object System.Windows.Interop.WindowInteropHelper $win).Handle
        [CompassoHudNative]::PinWidgetToDesktop($ih)
    }
    Sync-TrayLabel
}

function Start-BackgroundHud {
    if ($script:isClosing -or $CaptureDir) { return }
    $edgeExe = Find-EdgeExe
    if (-not $edgeExe) { return }
    $bgUrl = "$baseUrl/?v=4.2&startup=1&bg=1"
    try {
        Start-Process -FilePath $edgeExe -ArgumentList @(
            "--app=$bgUrl",
            "--window-size=320,240",
            "--window-position=-32000,-32000",
            "--user-data-dir=$browserProfile"
        ) | Out-Null
    } catch {}
}

function Open-FullPanel([string]$blockDomain = '', [string]$openFeature = '', [string]$tabName = '') {
    $script:userHidWidget = $false
    $hasDeepLink = [bool]($blockDomain -or $openFeature -or $tabName)
    $huds = [CompassoHudNative]::FindCompassoHudWindows()
    $panelHud = $huds | Where-Object { $_.Title -eq (U 'Compasso \u2022 Painel') -or $_.Title -eq (U 'Compasso \u2022 Login') } | Select-Object -First 1
    if ($panelHud -and -not $hasDeepLink) {
        [CompassoHudNative]::RestoreForegroundHud($panelHud.Hwnd)
        return
    }
    # Libera a webcam do HUD invisivel antes de abrir o painel completo e pausa respawn por 8s
    $script:lastBgRespawnAt = Get-Date
    $widgetPrefix = (U 'Compasso \u2022 Widget')
    foreach ($wh in $huds) {
        if ($wh.Title -eq $widgetPrefix -or $wh.Title.StartsWith("$widgetPrefix | ")) {
            [CompassoHudNative]::CloseHud($wh.Hwnd) | Out-Null
        }
    }
    $edgeExe = Find-EdgeExe
    $qs = @('panel=1')
    if ($blockDomain) { $qs += "block=$blockDomain" }
    if ($openFeature) { $qs += "open=$openFeature" }
    if ($tabName)     { $qs += "tab=$tabName" }
    $url = "$baseUrl/?" + ($qs -join '&')
    if ($edgeExe) {
        Start-Process -FilePath $edgeExe -ArgumentList @("--app=$url", "--window-size=1080,820", "--disable-logging", "--log-level=3", "--user-data-dir=$browserProfile") | Out-Null
    } else {
        Start-Process $url | Out-Null
    }
}

function Shutdown-Compasso {
    if ($script:isClosing) { return }
    $script:isClosing = $true
    Invoke-CompassoPost 'shutdown' | Out-Null
    try {
        foreach ($h in [CompassoHudNative]::FindCompassoHudWindows()) {
            [CompassoHudNative]::CloseHud($h.Hwnd)
        }
    } catch {}
    $tray.Visible = $false
    $tray.Dispose()
    try { $toastWin.Close() } catch {}
    try { $win.Close() } catch {}
    [System.Windows.Threading.Dispatcher]::CurrentDispatcher.BeginInvokeShutdown([System.Windows.Threading.DispatcherPriority]::Background)
}

$BtnHideWidget.Add_Click({ Hide-WidgetToTray $true })
$BtnOpenPanel.Add_Click({ Open-FullPanel })
$BtnOpenPanelDock.Add_Click({ Open-FullPanel })
$BtnOpenMentor.Add_Click({ Open-FullPanel '' 'mentor' '' })
$BtnOpenVoice.Add_Click({ Open-FullPanel '' 'voice' '' })
$BtnOpenBreathe.Add_Click({ Open-FullPanel '' 'breathe' '' })
$BtnOpenReport.Add_Click({ Open-FullPanel '' '' 'report' })
$BtnToggleHands.Add_Click({ $script:handsSession = -not $script:handsSession; Update-ClockDisplay })
$BtnTogglePause.Add_Click({
    $active = $null -ne $script:latestState -and $null -ne $script:latestState.active
    if ($active) { Invoke-CompassoPost 'pause' | Out-Null }
    else { Invoke-CompassoPost 'start' '{"project":"Uso Cont\u00EDnuo (IA \u00B7 Autom\u00E1tico)","goal":0,"capture_enabled":true,"allow_ai_upload":false}' | Out-Null }
})
$BtnFinish.Add_Click({ Invoke-CompassoPost 'finish' | Out-Null })
$BtnCancel.Add_Click({
    $ans = [System.Windows.Forms.MessageBox]::Show(
        (U 'Descartar a sess\u00E3o atual e apagar seus registros deste bloco?'),
        'Compasso',
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Question
    )
    if ($ans -eq [System.Windows.Forms.DialogResult]::Yes) {
        Invoke-CompassoPost 'cancel' | Out-Null
    }
})
$BtnShutdown.Add_Click({ Shutdown-Compasso })

$wpfMenu = New-Object System.Windows.Controls.ContextMenu
$mOpen = New-Object System.Windows.Controls.MenuItem; $mOpen.Header = 'Abrir Painel Completo'; $mOpen.Add_Click({ Open-FullPanel })
$mMentor = New-Object System.Windows.Controls.MenuItem; $mMentor.Header = (U '\u2726 Abrir Mentor Cient\u00EDfico'); $mMentor.Add_Click({ Open-FullPanel '' 'mentor' '' })
$mVoice = New-Object System.Windows.Controls.MenuItem; $mVoice.Header = 'Comandos de Voz & Diálogo'; $mVoice.Add_Click({ Open-FullPanel '' 'voice' '' })
$mRep = New-Object System.Windows.Controls.MenuItem; $mRep.Header = (U 'Relat\u00F3rio & Desempenho'); $mRep.Add_Click({ Open-FullPanel '' '' 'report' })
$mMode = New-Object System.Windows.Controls.MenuItem; $mMode.Header = (U 'Alternar Hora Local / Sess\u00E3o'); $mMode.Add_Click({ $script:handsSession = -not $script:handsSession; Update-ClockDisplay })
$mTopRight = New-Object System.Windows.Controls.MenuItem; $mTopRight.Header = 'Reposicionar no canto superior direito'; $mTopRight.Add_Click({ Reset-WidgetTopRight })
$mDesk = New-Object System.Windows.Controls.MenuItem; $mDesk.Header = (U 'Fixar apenas na \u00C1rea de Trabalho'); $mDesk.IsCheckable = $true; $mDesk.IsChecked = $true; $mDesk.Add_Click({ Set-DesktopOnlyMode ([bool]$mDesk.IsChecked) })
$mPause = New-Object System.Windows.Controls.MenuItem; $mPause.Header = 'Pausar / Retomar Monitoramento'; $mPause.Add_Click({ Invoke-CompassoPost 'pause' | Out-Null })
$mHide = New-Object System.Windows.Controls.MenuItem; $mHide.Header = (U 'Tirar Rel\u00F3gio da Tela (Bandeja)'); $mHide.Add_Click({ Hide-WidgetToTray $true })
$mExit = New-Object System.Windows.Controls.MenuItem; $mExit.Header = 'Encerrar Compasso'; $mExit.Add_Click({ Shutdown-Compasso })
$wpfMenu.Items.Add($mOpen) | Out-Null
$wpfMenu.Items.Add($mMentor) | Out-Null
$wpfMenu.Items.Add($mVoice) | Out-Null
$wpfMenu.Items.Add($mRep) | Out-Null
$wpfMenu.Items.Add((New-Object System.Windows.Controls.Separator)) | Out-Null
$wpfMenu.Items.Add($mMode) | Out-Null
$wpfMenu.Items.Add($mTopRight) | Out-Null
$wpfMenu.Items.Add($mDesk) | Out-Null
$wpfMenu.Items.Add($mPause) | Out-Null
$wpfMenu.Items.Add((New-Object System.Windows.Controls.Separator)) | Out-Null
$wpfMenu.Items.Add($mHide) | Out-Null
$wpfMenu.Items.Add($mExit) | Out-Null
$DialShell.ContextMenu = $wpfMenu

$trayToggleWidgetItem.Add_Click({ if ($win.IsVisible) { Hide-WidgetToTray $true } else { Show-FloatingWidget } })
$trayOpenPanelItem.Add_Click({ Open-FullPanel })
$trayDesktopModeItem.Add_Click({
    $next = (-not $script:desktopOnly)
    $mDesk.IsChecked = $next
    Set-DesktopOnlyMode $next
})
$trayPauseItem.Add_Click({ Invoke-CompassoPost 'pause' | Out-Null })
$trayExitItem.Add_Click({ Shutdown-Compasso })
$tray.Add_DoubleClick({
    if ($win.IsVisible) { Open-FullPanel } else { Show-FloatingWidget }
})

$clockTimer = New-Object System.Windows.Threading.DispatcherTimer
$clockTimer.Interval = [TimeSpan]::FromMilliseconds(250)
$clockTimer.Add_Tick({ Update-ClockDisplay })

$syncTimer = New-Object System.Windows.Threading.DispatcherTimer
$syncTimer.Interval = [TimeSpan]::FromMilliseconds(150)
$script:bootCycles = 0
$syncTimer.Add_Tick({
    if ($script:isClosing) { return }
    $script:bootCycles++
    if ($script:bootCycles -eq 40) { $syncTimer.Interval = [TimeSpan]::FromMilliseconds(450) }

    try {
        $raw = $http.GetStringAsync("$baseUrl/api/state").GetAwaiter().GetResult()
        $st = $raw | ConvertFrom-Json
        $script:latestState = $st
        if ($st.token) { $script:lastToken = $st.token }
        $script:seenBackend = $true
        $script:failTicks = 0
    } catch {
        $script:failTicks++
        if ($script:seenBackend -and $script:failTicks -ge 3) {
            Shutdown-Compasso
            return
        }
    }

    if (-not $CaptureDir) {
        if ($script:desktopOnly -and $win.IsVisible) {
            $ih = (New-Object System.Windows.Interop.WindowInteropHelper $win).Handle
            [CompassoHudNative]::PinWidgetToDesktop($ih)
        }
        $huds = [CompassoHudNative]::FindCompassoHudWindows()
        $hasPanelOrLogin = $false
        $hasWidgetHud = $false
        $widgetPrefix = (U 'Compasso \u2022 Widget')
        foreach ($h in $huds) {
            if ($h.Title -eq (U 'Compasso \u2022 Painel') -or $h.Title -eq (U 'Compasso \u2022 Login')) {
                $hasPanelOrLogin = $true
                $script:sawPanelOrLogin = $true
                $script:lastBgRespawnAt = [DateTime]::MinValue
                if (($h.ExStyle -band 0x00080080) -ne 0) {
                    [CompassoHudNative]::RestoreForegroundHud($h.Hwnd) | Out-Null
                }
            }
        }
        foreach ($h in $huds) {
            if ($h.Title -eq $widgetPrefix -or $h.Title.StartsWith("$widgetPrefix | ")) {
                if ($hasPanelOrLogin) {
                    [CompassoHudNative]::CloseHud($h.Hwnd) | Out-Null
                } else {
                    $hasWidgetHud = $true
                    $script:hiddenHudHwnd = $h.Hwnd
                    [CompassoHudNative]::HideBackgroundHud($h.Hwnd) | Out-Null
                    if ($h.Title.StartsWith("$widgetPrefix | ")) {
                        $sig = $h.Title.Substring($widgetPrefix.Length + 3)
                        if ($sig -ne $script:lastSignalKey) {
                            $script:lastSignalKey = $sig
                            if ($sig -match '^PHONE#') {
                                Show-PartnerToast 'PHONE'
                            } elseif ($sig -match '^BLOCK:([^#]+)#') {
                                Show-PartnerToast 'BLOCK' $Matches[1]
                            } elseif ($sig -match '^TIP:([^|]+)\|([^#]+)#') {
                                Show-PartnerToast 'TIP' $Matches[1] $Matches[2]
                            }
                        }
                    }
                }
            }
        }
        if (-not $hasPanelOrLogin) {
            if ($script:autoHidForPanel -and -not $script:userHidWidget) {
                $script:autoHidForPanel = $false
                Show-FloatingWidget
            }
            # Backend Python ja monitora janelas e dispara notificacoes cientificas sem precisar abrir janela fantasma do Edge.
        }
    }
})

Load-WidgetPos
Update-ClockDisplay
$win.Show()
Sync-TrayLabel
$clockTimer.Start()
$syncTimer.Start()

if ($CaptureDir) {
    if (-not (Test-Path $CaptureDir)) { New-Item -ItemType Directory -Path $CaptureDir -Force | Out-Null }
    $capTimer = New-Object System.Windows.Threading.DispatcherTimer
    $capTimer.Interval = [TimeSpan]::FromMilliseconds(900)
    $capTimer.Add_Tick({
        $capTimer.Stop()
        Update-ClockDisplay
        $win.Dispatcher.Invoke([Action]{}, [System.Windows.Threading.DispatcherPriority]::Render)
        $rtb1 = New-Object System.Windows.Media.Imaging.RenderTargetBitmap(264, 272, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
        $rtb1.Render($win.Content)
        $e1 = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
        $e1.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($rtb1))
        $f1 = [IO.File]::Create((Join-Path $CaptureDir 'wpf_widget_rest.png'))
        $e1.Save($f1); $f1.Close()

        Set-HoverState $true
        $WidgetRoot.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $null)
        $HoverControls.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $null)
        $WidgetRoot.Opacity = 0.96
        $HoverControls.Opacity = 1.0
        $HoverControls.IsHitTestVisible = $true
        $win.Dispatcher.Invoke([Action]{}, [System.Windows.Threading.DispatcherPriority]::Render)
        $rtb2 = New-Object System.Windows.Media.Imaging.RenderTargetBitmap(264, 272, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
        $rtb2.Render($win.Content)
        $e2 = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
        $e2.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($rtb2))
        $f2 = [IO.File]::Create((Join-Path $CaptureDir 'wpf_widget_hover.png'))
        $e2.Save($f2); $f2.Close()

        $script:isClosing = $true
        $tray.Visible = $false
        $tray.Dispose()
        try { $toastWin.Close() } catch {}
        $win.Close()
        [System.Windows.Threading.Dispatcher]::CurrentDispatcher.BeginInvokeShutdown([System.Windows.Threading.DispatcherPriority]::Background)
    })
    $capTimer.Start()
}

$app = New-Object System.Windows.Application
$app.ShutdownMode = [System.Windows.ShutdownMode]::OnExplicitShutdown
$app.Run() | Out-Null
$clockTimer.Stop()
$syncTimer.Stop()
if ($tray) { $tray.Visible = $false; $tray.Dispose() }
if ($mutex) { try { $mutex.ReleaseMutex() } catch {}; $mutex.Dispose() }

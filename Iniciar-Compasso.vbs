' Compasso 4.2 PRO — Inicializador silencioso para Windows (sem janela preta de terminal)
Option Explicit

Dim shell, fso, rootDir, appPy, args, i, argStr, pyCmd

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
appPy = fso.BuildPath(rootDir, "app.py")
shell.CurrentDirectory = rootDir

argStr = ""
If WScript.Arguments.Count > 0 Then
  For i = 0 To WScript.Arguments.Count - 1
    If Len(argStr) > 0 Then argStr = argStr & " "
    argStr = argStr & """" & Replace(WScript.Arguments(i), """", """""") & """"
  Next
Else
  argStr = "--startup"
End If

Function HasExecutable(exeName)
  On Error Resume Next
  Dim code
  code = shell.Run("cmd.exe /c where " & exeName & " >nul 2>&1", 0, True)
  HasExecutable = (Err.Number = 0 And code = 0)
  Err.Clear
End Function

If HasExecutable("pythonw.exe") Then
  pyCmd = "pythonw.exe """ & appPy & """ " & argStr
ElseIf HasExecutable("pyw.exe") Then
  pyCmd = "pyw.exe -3 """ & appPy & """ " & argStr
ElseIf HasExecutable("python.exe") Then
  pyCmd = "python.exe """ & appPy & """ " & argStr
ElseIf HasExecutable("py.exe") Then
  pyCmd = "py.exe -3 """ & appPy & """ " & argStr
Else
  MsgBox "Python 3.9+ nao encontrado neste computador. Instale o Python 3 em python.org para executar o Compasso.", vbExclamation, "Compasso"
  WScript.Quit 1
End If

' 0 = oculto (zero janela de terminal), False = assincrono
shell.Run pyCmd, 0, False

#ifndef AppName
  #define AppName "WebBooks"
#endif
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef ExeFile
  #define ExeFile "WebBooks.exe"
#endif
#ifndef SetupBaseName
  #define SetupBaseName "WebBooks-Setup"
#endif
#ifndef SourceExe
  #define SourceExe "..\dist-win\WebBooks.exe"
#endif
#ifndef OutputDir
  #define OutputDir "..\dist-win"
#endif

[Setup]
AppId={{8E5F2A7C-9D31-4B6A-A2E8-1C4B7F9D03E1}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppName}
AppPublisherURL=https://github.com/martingrigorev/webbooks
AppSupportURL=https://github.com/martingrigorev/webbooks/issues
AppUpdatesURL=https://github.com/martingrigorev/webbooks/releases
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
OutputDir={#OutputDir}
OutputBaseFilename={#SetupBaseName}
SetupIconFile=windows\WebBooks.ico
UninstallDisplayIcon={app}\{#ExeFile}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
VersionInfoVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} Setup

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceExe}"; DestDir: "{app}"; DestName: "{#ExeFile}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#ExeFile}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#ExeFile}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#ExeFile}"; Description: "{cm:LaunchProgram,{#StringChange(AppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

Target {{installer_target}}
Unicode {{unicode}}
ManifestDPIAware true
; Add in `dpiAwareness` `PerMonitorV2` to manifest for Windows 10 1607+ (note this should not affect lower versions since they should be able to ignore this and pick up `dpiAware` `true` set by `ManifestDPIAware true`)
; Currently undocumented on NSIS's website but is in the Docs folder of source tree, see
; https://github.com/kichik/nsis/blob/5fc0b87b819a9eec006df4967d08e522ddd651c9/Docs/src/attributes.but#L286-L300
; https://github.com/tauri-apps/tauri/pull/10106
ManifestDPIAwareness PerMonitorV2

!if "{{compression}}" == "none"
  SetCompress off
!else
  ; Set the compression algorithm. We default to LZMA.
  SetCompressor /SOLID "{{compression}}"
!endif

; Keep above !include to stay ahead of any plugin command
; see https://github.com/tauri-apps/tauri/pull/15422#discussion_r3289239624
{{#if signed_plugins_path}}
!addplugindir "{{signed_plugins_path}}"
{{else}}
{{#each additional_plugins_paths}}
!addplugindir "{{this}}"
{{/each}}
{{/if}}

!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh
!include WordFunc.nsh
!include "FileAssociation.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "Win\RestartManager.nsh"
!include "StrFunc.nsh"
${StrCase}
${StrLoc}

; The tauri directory, i.e. the one holding `tauri.conf.json`. Defined here
; rather than with the other defines below because the installer hooks are
; included on the next line and a hook can only use what is already defined,
; and pointing at a file kept next to the config is what a hook needs it for:
;   !define MUI_UNICON "${TAURIDIR}\nsis\uninstall.ico"
{{#if tauri_dir}}
!define TAURIDIR "{{tauri_dir}}"
{{/if}}

{{#if installer_hooks}}
!include "{{installer_hooks}}"
{{/if}}

!define MANUFACTURER "{{manufacturer}}"
!define PRODUCTNAME "{{product_name}}"
!define VERSION "{{version}}"
!define VERSIONWITHBUILD "{{version_with_build}}"
!define HOMEPAGE "{{homepage}}"
!define INSTALLMODE "{{install_mode}}"
!define LICENSE "{{license}}"
!define INSTALLERICON "{{installer_icon}}"
!define SIDEBARIMAGE "{{sidebar_image}}"
!define HEADERIMAGE "{{header_image}}"
!define UNINSTALLERICON "{{uninstaller_icon}}"
!define UNINSTALLERHEADERIMAGE "{{uninstaller_header_image}}"
!define MAINBINARYNAME "{{main_binary_name}}"
!define MAINBINARYSRCPATH "{{main_binary_path}}"
!define BUNDLEID "{{bundle_id}}"
!define COPYRIGHT "{{copyright}}"
!define OUTFILE "{{out_file}}"
!define ARCH "{{arch}}"
!define ALLOWDOWNGRADES "{{allow_downgrades}}"
!define DISPLAYLANGUAGESELECTOR "{{display_language_selector}}"
!define INSTALLWEBVIEW2MODE "{{install_webview2_mode}}"
!define WEBVIEW2INSTALLERARGS "{{webview2_installer_args}}"
!define WEBVIEW2BOOTSTRAPPERPATH "{{webview2_bootstrapper_path}}"
!define WEBVIEW2INSTALLERPATH "{{webview2_installer_path}}"
!define MINIMUMWEBVIEW2VERSION "{{minimum_webview2_version}}"
!define WINDOWSUNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall"
!define UNINSTKEY "${WINDOWSUNINSTKEY}\${PRODUCTNAME}"
!define MANUKEY "Software\${MANUFACTURER}"
!define MANUPRODUCTKEY "${MANUKEY}\${PRODUCTNAME}"
!define UNINSTALLERSIGNCOMMAND "{{uninstaller_sign_cmd}}"
!define ESTIMATEDSIZE "{{estimated_size}}"
!define STARTMENUFOLDER "{{start_menu_folder}}"

; Tactica dark slate & emerald brand palette
!define TACTICA_BG_COLOR 0x0E1116
!define TACTICA_BG_ELEVATED 0x161B22
!define TACTICA_TEXT_COLOR 0xF0F3F7
!define TACTICA_TEXT_MUTED 0x8B949E
; Win32 COLORREF (0x00BBGGRR) for minimal splash & progress bar theming
!define TACTICA_EMERALD_COLORREF 0x81B910       ; #10B981
!define TACTICA_BG_ELEVATED_COLORREF 0x221B16   ; #161B22
!define TACTICA_TRACK_COLORREF 0x2B221C         ; #1C222B
!define TACTICA_BORDER_COLORREF 0x332A23        ; #232A33

!define /ifndef PBM_SETBARCOLOR 0x0409
!define /ifndef PBM_SETBKCOLOR 0x2001
!define /ifndef STM_SETIMAGE 0x0172
!define /ifndef WM_SETFONT 0x0030

# additional plugins
;
; Keep above the includes below, they use plugin commands
!addplugindir "${ADDITIONALPLUGINSPATH}"

; Command line arguments without the executable path
Var InstallerArgs

; Command line flags, set to 1 when the flag was passed to the installer
Var PassiveMode    ; /P
Var UpdateMode     ; /UPDATE
Var NoShortcutMode ; /NS

; Set to 1 when a newer version is run interactively over an existing NSIS
; installation so setup skips straight to InstFiles and auto-relaunches
Var AutoUpgradeMode

; Start menu folder picked in the start menu page,
; also used by the uninstaller to find the shortcut to delete
Var AppStartMenuFolder

; Uninstall registry key of a previous WiX installation,
; empty when we are not migrating away from WiX
Var WixUninstallKey

; Install directory of a previous installation, read from the registry
Var PreviousInstallDir

; Main binary name of a previous installation, read from the registry.
; We used to use the product name as main binary name,
; so this is not necessarily `${MAINBINARYNAME}.exe`
Var OldMainBinaryName

; Install directory passed with `/D=`, empty if there is none.
; Kept because `MULTIUSER_INIT` overwrites $INSTDIR when install mode is `both`
Var CmdLineInstallDir

; Version of a previous installation, empty if there is none
Var ExistingVersion

; How ${VERSION} compares to the version of a previous installation,
; 0 if equal, 1 if we are upgrading and -1 if we are downgrading
Var VersionCompareResult

; Variables for the inlined reinstall/upgrade/uninstall custom page
Var ReinstallPageCheck
Var ReinstallMessage
Var ReinstallFirstOptionText
Var ReinstallSecondOptionText
Var ChooseHowToInstallText
Var ReinstallDialog
Var ReinstallLabel
Var ReinstallFirstOption
Var ReinstallSecondOption
Var ReinstallSelection
Var WixSearchIndex
Var WixSearchKey
Var WixDisplayName
Var WixPublisher
Var WixUninstallString
Var WixMsiexecOffset
Var WixSearchResult
Var ExistingUninstallKeyValue
Var ExistingUninstallString
Var ExistingVersionKind
Var UninstallCommand
Var UninstallExitCode

; Handles for the frameless minimal Discord-style splash card
Var SplashBitmapHandle
Var SplashBgCtl
Var SplashStatusCtl
Var SplashFontHandle
Var SplashStatusText
Var IsFreshInteractiveInstall
Var SplashDialog
Var SplashInstallBtn
Var SplashCloseBtn

ShowInstDetails nevershow

; Macros and variables only, with no instructions and no dependency on installer
; state, so that they stay safe to include from anywhere in a template
!include "console.nsh"
!include "context.nsh"
!include "dpi.nsh"
!include "process.nsh"
!include "shell.nsh"

; Functions built on top of the macros above
!include "shortcuts.nsh"

Name "${PRODUCTNAME}"
BrandingText "${COPYRIGHT}"
OutFile "${OUTFILE}"

; We don't actually use this value as default install path,
; it's just for nsis to append the product name folder in the directory selector
; https://nsis.sourceforge.io/Reference/InstallDir
!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName" "${PRODUCTNAME}"
VIAddVersionKey "FileDescription" "${PRODUCTNAME}"
VIAddVersionKey "LegalCopyright" "${COPYRIGHT}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

; Uninstaller signing command
!if "${UNINSTALLERSIGNCOMMAND}" != ""
  !uninstfinalize '${UNINSTALLERSIGNCOMMAND}'
!endif

; Handle install mode, `perUser`, `perMachine` or `both`
!if "${INSTALLMODE}" == "perMachine"
  RequestExecutionLevel admin
!endif

!if "${INSTALLMODE}" == "currentUser"
  RequestExecutionLevel user
!endif

!if "${INSTALLMODE}" == "both"
  !define MULTIUSER_MUI
  !define MULTIUSER_INSTALLMODE_INSTDIR "${PRODUCTNAME}"
  !define MULTIUSER_INSTALLMODE_COMMANDLINE
  !if "${ARCH}" == "x64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !else if "${ARCH}" == "arm64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !endif
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_KEY "${UNINSTKEY}"
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_VALUENAME "CurrentUser"
  !define MULTIUSER_INSTALLMODEPAGE_SHOWUSERNAME
  !define MULTIUSER_INSTALLMODE_FUNCTION SetMultiUserInstallLocation
  !define MULTIUSER_EXECUTIONLEVEL Highest
  !include MultiUser.nsh
!endif

; MUI2 dark slate & emerald theme
!define MUI_BGCOLOR 0E1116
!define MUI_TEXTCOLOR F0F3F7
!define MUI_INSTFILESPAGE_COLORS "F0F3F7 0E1116"
!define MUI_DIRECTORYPAGE_BGCOLOR 161B22
!define MUI_DIRECTORYPAGE_TEXTCOLOR F0F3F7
!define MUI_STARTMENUPAGE_BGCOLOR 161B22
!define MUI_STARTMENUPAGE_TEXTCOLOR F0F3F7
!define MUI_CUSTOMFUNCTION_GUIINIT GuiInitDark
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.GuiInitDark

; Installer icon, unless an installer hook already defined one
!if "${INSTALLERICON}" != ""
  !ifndef MUI_ICON
    !define MUI_ICON "${INSTALLERICON}"
  !endif
!endif

; Installer splash / sidebar image
!if "${SIDEBARIMAGE}" != ""
  !define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDEBARIMAGE}"
  ReserveFile "${SIDEBARIMAGE}"
!endif

; Enable header images for installer and uninstaller pages when either image is configured.
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
!else if "${UNINSTALLERHEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
!endif

; Place header bitmap flush right (matches Tactica header.bmp layout)
!ifdef MUI_HEADERIMAGE
  !define MUI_HEADERIMAGE_RIGHT
!endif

; Installer header image
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE_BITMAP "${HEADERIMAGE}"
!endif

; Uninstaller header image
!if "${UNINSTALLERHEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE_UNBITMAP "${UNINSTALLERHEADERIMAGE}"
!endif

; Uninstaller icon, unless an installer hook already defined one
!if "${UNINSTALLERICON}" != ""
  !ifndef MUI_UNICON
    !define MUI_UNICON "${UNINSTALLERICON}"
  !endif
!endif

; Define registry key to store installer language
!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

; Installer pages, must be ordered as they appear
; 1. Welcome Page
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassiveOrUpgrade
!insertmacro MUI_PAGE_WELCOME

; 2. License Page (if defined)
!if "${LICENSE}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassiveOrUpgrade
  !insertmacro MUI_PAGE_LICENSE "${LICENSE}"
!endif

; 3. Install mode (if it is set to `both`)
!if "${INSTALLMODE}" == "both"
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassiveOrUpgrade
  !insertmacro MULTIUSER_PAGE_INSTALLMODE
!endif

; 4. Custom page to ask user if he wants to reinstall/uninstall
;    only if a previous installation was detected (inlined for dark slate styling
;    and automatic upgrade skip)
Page custom PageReinstall PageLeaveReinstall

; 5. Choose install directory page
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassiveOrUpgrade
!define MUI_PAGE_CUSTOMFUNCTION_SHOW DirectoryShowDark
!insertmacro MUI_PAGE_DIRECTORY

; 6. Start menu shortcut page
!if "${STARTMENUFOLDER}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassiveOrUpgrade
  !define MUI_STARTMENUPAGE_DEFAULTFOLDER "${STARTMENUFOLDER}"
!else
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
!endif
!insertmacro MUI_PAGE_STARTMENU Application $AppStartMenuFolder

; 6b. Minimal Install button card (fresh interactive installs only; upgrades stay zero-click)
Page custom FreshInstallPage

; 7. Installation page
!define MUI_PAGE_CUSTOMFUNCTION_SHOW InstFilesShowDark
!insertmacro MUI_PAGE_INSTFILES

; 8. Finish page
;
; Don't auto jump to finish page after installation page,
; because the installation page has useful info that can be used debug any issues with the installer.
!define MUI_FINISHPAGE_NOAUTOCLOSE
; Use show readme button in the finish page as a button create a desktop shortcut
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(createDesktop)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateOrUpdateDesktopShortcut
; Show run app after installation.
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION RunMainBinary
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassiveOrUpgrade
; Allow hooks to `!undef` or redefine the finish page defines above
!ifmacrodef NSIS_HOOK_PREFINISHPAGE
  !insertmacro NSIS_HOOK_PREFINISHPAGE
!endif
!insertmacro MUI_PAGE_FINISH

Function RunMainBinary
  nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
FunctionEnd

; Uninstaller Pages
; 1. Confirm uninstall page
!include "pages\uninstall-confirm.nsh"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.DarkConfirmShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.ConfirmLeave
!define MUI_PAGE_CUSTOMFUNCTION_PRE un.SkipIfPassive
!insertmacro MUI_UNPAGE_CONFIRM

; 2. Uninstalling Page
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.InstFilesShowDark
!insertmacro MUI_UNPAGE_INSTFILES

;Languages
; PageReinstall reads the misspelled `choowHowToInstall` as a fallback, and makensis warns
; about a language string that is read but never set, so default it to an empty string for
; every language. This runs before the language files are included, so a custom language
; file that only defines the old spelling overrides the default and the fallback shows its
; text. `0` as the language id means the language inserted right above.
; TODO: remove the `choowHowToInstall` fallback in a future major version
{{#each languages}}
!insertmacro MUI_LANGUAGE "{{this}}"
LangString choowHowToInstall 0 ""
{{/each}}
!insertmacro MUI_RESERVEFILE_LANGDLL
{{#each language_files}}
  !include "{{this}}"
{{/each}}

; Dark slate & emerald frame / header / branding styling (runs after MUI_GUIINIT)
Function GuiInitDark
  SetCtlColors $HWNDPARENT ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Header.Background "" ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Header.Text ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Header.SubText ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Branding.Background ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Branding.Text ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
FunctionEnd

Function un.GuiInitDark
  SetCtlColors $HWNDPARENT ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Header.Background "" ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Header.Text ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Header.SubText ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Branding.Background ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.Branding.Text ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
FunctionEnd

Function DirectoryShowDark
  SetCtlColors $mui.DirectoryPage ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.DirectoryPage.Text ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  System::Call 'UXTHEME::SetWindowTheme(p $mui.DirectoryPage.DirectoryBox, w " ", w " ")'
  SetCtlColors $mui.DirectoryPage.DirectoryBox ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.DirectoryPage.Directory ${TACTICA_TEXT_COLOR} ${TACTICA_BG_ELEVATED}
  SetCtlColors $mui.DirectoryPage.SpaceRequired ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.DirectoryPage.SpaceAvailable ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
FunctionEnd

Function ApplyMinimalSplashFrame
  ; Hide all classic MUI2 chrome, header, footer, buttons, branding
  GetDlgItem $0 $HWNDPARENT 1034
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1037
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1038
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1039
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1044
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1046
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1028
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1256
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1035
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 2
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 0

  SetCtlColors $HWNDPARENT ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}

  ; Strip titlebar, thick frame, sysmenu, and modal borders -> frameless WS_POPUP card
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16)i.r0'
  IntOp $0 $0 & 0xFF30FFFF
  IntOp $0 $0 | 0x80000000
  System::Call 'user32::SetWindowLongW(p $HWNDPARENT, i -16, i r0)'
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -20)i.r0'
  IntOp $0 $0 & 0xFFFFFCFE
  System::Call 'user32::SetWindowLongW(p $HWNDPARENT, i -20, i r0)'

  ; Query per-monitor DPI (fallback 96 on older Windows)
  System::Call 'user32::GetDpiForWindow(p $HWNDPARENT)i.r1'
  ${If} $1 < 72
    StrCpy $1 96
  ${EndIf}

  ; Scale 360x260 logical splash card to exact DPI pixels and center on primary display
  System::Call 'kernel32::MulDiv(i 360, i r1, i 96)i.r2'
  System::Call 'kernel32::MulDiv(i 260, i r1, i 96)i.r3'
  System::Call 'user32::GetSystemMetrics(i 0)i.r4'
  System::Call 'user32::GetSystemMetrics(i 1)i.r5'
  IntOp $4 $4 - $2
  IntOp $4 $4 / 2
  IntOp $5 $5 - $3
  IntOp $5 $5 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r4, i r5, i r2, i r3, i 0x0024)'

  ; Native smooth rounded corners + subtle border on Windows 11 (fallback region on Win10)
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 34, *i ${TACTICA_BORDER_COLORREF}, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 33, *i 2, i 4)i.r6'
  ${If} $6 <> 0
    System::Call 'kernel32::MulDiv(i 24, i r1, i 96)i.r7'
    System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r2, i r3, i r7, i r7)p.r8'
    System::Call 'user32::SetWindowRgn(p $HWNDPARENT, p r8, i 1)'
  ${EndIf}
FunctionEnd

Function FreshInstallClick
  ; Advance immediately to InstFiles progress card
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $HWNDPARENT 0x0111 1 $0
FunctionEnd

Function FreshInstallClose
  Quit
FunctionEnd

Function FreshInstallPage
  ${If} $IsFreshInteractiveInstall <> 1
    Abort
  ${EndIf}

  nsDialogs::Create 1018
  Pop $SplashDialog
  ${If} $SplashDialog == error
    Abort
  ${EndIf}

  Call ApplyMinimalSplashFrame
  SetCtlColors $SplashDialog ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  System::Call 'user32::SetWindowPos(p $SplashDialog, p 0, i 0, i 0, i r2, i r3, i 0x0004)'

  ; Background splash artwork
  !if "${SIDEBARIMAGE}" != ""
    InitPluginsDir
    File /oname=$PLUGINSDIR\splash.bmp "${SIDEBARIMAGE}"
    System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\splash.bmp", i 0, i r2, i r3, i 0x10)p.r9'
    StrCpy $SplashBitmapHandle $9
    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i r2, i r3, p $SplashDialog, p 0, p 0, p 0)p.r9'
    StrCpy $SplashBgCtl $9
    SendMessage $SplashBgCtl ${STM_SETIMAGE} 0 $SplashBitmapHandle
    System::Call 'user32::SetWindowPos(p $SplashBgCtl, p 1, i 0, i 0, i r2, i r3, i 0x0010)'
  !endif

  ; Clean Segoe UI font scaled to DPI
  System::Call 'kernel32::MulDiv(i -13, i r1, i 96)i.r8'
  System::Call 'gdi32::CreateFontW(i r8, i 0, i 0, i 0, i 600, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI")p.r9'
  StrCpy $SplashFontHandle $9

  ; Minimal emerald "Install" button centered near bottom
  System::Call 'kernel32::MulDiv(i 148, i r1, i 96)i.r4'
  System::Call 'kernel32::MulDiv(i 34, i r1, i 96)i.r5'
  System::Call 'kernel32::MulDiv(i 106, i r1, i 96)i.r6'
  System::Call 'kernel32::MulDiv(i 188, i r1, i 96)i.r7'
  System::Call 'user32::CreateWindowExW(i 0, w "BUTTON", w "Install", i 0x50018001, i r6, i r7, i r4, i r5, p $SplashDialog, p 0, p 0, p 0)p.r9'
  StrCpy $SplashInstallBtn $9
  SetCtlColors $SplashInstallBtn 0x08130D 0x10B981
  SendMessage $SplashInstallBtn ${WM_SETFONT} $SplashFontHandle 1
  ${NSD_OnClick} $SplashInstallBtn FreshInstallClick

  ; Subtle top-right close button ("×")
  System::Call 'kernel32::MulDiv(i 28, i r1, i 96)i.r4'
  System::Call 'kernel32::MulDiv(i 28, i r1, i 96)i.r5'
  System::Call 'kernel32::MulDiv(i 324, i r1, i 96)i.r6'
  System::Call 'kernel32::MulDiv(i 8, i r1, i 96)i.r7'
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "×", i 0x50000101, i r6, i r7, i r4, i r5, p $SplashDialog, p 0, p 0, p 0)p.r9'
  StrCpy $SplashCloseBtn $9
  SetCtlColors $SplashCloseBtn ${TACTICA_TEXT_MUTED} transparent
  SendMessage $SplashCloseBtn ${WM_SETFONT} $SplashFontHandle 1
  ${NSD_OnClick} $SplashCloseBtn FreshInstallClose

  ${NSD_SetFocus} $SplashInstallBtn
  nsDialogs::Show
FunctionEnd

Function InstFilesShowDark
  Call ApplyMinimalSplashFrame
  ShowWindow $mui.InstFilesPage.ShowDetailsButton 0
  ShowWindow $mui.InstFilesPage.Log 0
  ShowWindow $mui.InstFilesPage.Text 0

  SetCtlColors $mui.InstFilesPage ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  System::Call 'user32::SetWindowPos(p $mui.InstFilesPage, p 0, i 0, i 0, i r2, i r3, i 0x0004)'

  ; Load high-DPI minimal splash artwork full-bleed behind status label & progress bar
  !if "${SIDEBARIMAGE}" != ""
    InitPluginsDir
    File /oname=$PLUGINSDIR\splash.bmp "${SIDEBARIMAGE}"
    System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\splash.bmp", i 0, i r2, i r3, i 0x10)p.r9'
    StrCpy $SplashBitmapHandle $9
    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5400000E, i 0, i 0, i r2, i r3, p $mui.InstFilesPage, p 0, p 0, p 0)p.r9'
    StrCpy $SplashBgCtl $9
    SendMessage $SplashBgCtl ${STM_SETIMAGE} 0 $SplashBitmapHandle
    System::Call 'user32::SetWindowPos(p $SplashBgCtl, p 1, i 0, i 0, i r2, i r3, i 0x0010)'
  !endif

  ; Position sleek slim emerald progress bar (236x5 centered near bottom)
  System::Call 'kernel32::MulDiv(i 236, i r1, i 96)i.r4'
  System::Call 'kernel32::MulDiv(i 5, i r1, i 96)i.r5'
  System::Call 'kernel32::MulDiv(i 62, i r1, i 96)i.r6'
  System::Call 'kernel32::MulDiv(i 210, i r1, i 96)i.r7'
  System::Call 'UXTHEME::SetWindowTheme(p $mui.InstFilesPage.ProgressBar, w " ", w " ")'
  SendMessage $mui.InstFilesPage.ProgressBar ${PBM_SETBKCOLOR} 0 ${TACTICA_TRACK_COLORREF}
  SendMessage $mui.InstFilesPage.ProgressBar ${PBM_SETBARCOLOR} 0 ${TACTICA_EMERALD_COLORREF}
  System::Call 'user32::SetWindowPos(p $mui.InstFilesPage.ProgressBar, p 0, i r6, i r7, i r4, i r5, i 0x0050)'

  ; Single minimal centered status line (zero verbose extraction text!)
  ${If} $UpdateMode = 1
    StrCpy $SplashStatusText "Updating Tactica"
  ${Else}
    StrCpy $SplashStatusText "Installing Tactica"
  ${EndIf}
  System::Call 'kernel32::MulDiv(i 300, i r1, i 96)i.r4'
  System::Call 'kernel32::MulDiv(i 20, i r1, i 96)i.r5'
  System::Call 'kernel32::MulDiv(i 30, i r1, i 96)i.r6'
  System::Call 'kernel32::MulDiv(i 182, i r1, i 96)i.r7'
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "$SplashStatusText", i 0x50000001, i r6, i r7, i r4, i r5, p $mui.InstFilesPage, p 0, p 0, p 0)p.r9'
  StrCpy $SplashStatusCtl $9
  SetCtlColors $SplashStatusCtl ${TACTICA_TEXT_MUTED} transparent
  System::Call 'kernel32::MulDiv(i -13, i r1, i 96)i.r8'
  System::Call 'gdi32::CreateFontW(i r8, i 0, i 0, i 0, i 400, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI")p.r9'
  StrCpy $SplashFontHandle $9
  SendMessage $SplashStatusCtl ${WM_SETFONT} $SplashFontHandle 1
  System::Call 'user32::SetWindowPos(p $SplashStatusCtl, p 0, i r6, i r7, i r4, i r5, i 0x0050)'
FunctionEnd

Function un.DarkConfirmShow
  Call un.ConfirmShow
  SetCtlColors $ConfirmPageDialog ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.UnConfirmPage.Text ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.UnConfirmPage.DirectoryText ${TACTICA_TEXT_MUTED} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.UnConfirmPage.Directory ${TACTICA_TEXT_COLOR} ${TACTICA_BG_ELEVATED}
  System::Call 'UXTHEME::SetWindowTheme(p $DeleteAppDataCheckbox, w " ", w " ")'
  SetCtlColors $DeleteAppDataCheckbox ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
FunctionEnd

Function un.InstFilesShowDark
  SetCtlColors $mui.InstFilesPage ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  SetCtlColors $mui.InstFilesPage.Text ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
  System::Call 'UXTHEME::SetWindowTheme(p $mui.InstFilesPage.ProgressBar, w " ", w " ")'
  SendMessage $mui.InstFilesPage.ProgressBar ${PBM_SETBKCOLOR} 0 ${TACTICA_BG_ELEVATED_COLORREF}
  SendMessage $mui.InstFilesPage.ProgressBar ${PBM_SETBARCOLOR} 0 ${TACTICA_EMERALD_COLORREF}
FunctionEnd

; Inlined from Tauri's `includes/pages/reinstall.nsh` so we can theme the dialog
; controls with Tactica's dark slate palette and skip straight to InstFiles on
; automatic upgrades over an existing NSIS installation.
Function FindWixInstall
  StrCpy $WixSearchResult ""
  StrCpy $WixSearchIndex 0
  wix_loop:
    EnumRegKey $WixSearchKey HKLM "${WINDOWSUNINSTKEY}" $WixSearchIndex
    StrCmp $WixSearchKey "" wix_loop_done ; Exit loop if there is no more keys to loop on
    IntOp $WixSearchIndex $WixSearchIndex + 1
    ReadRegStr $WixDisplayName HKLM "${WINDOWSUNINSTKEY}\$WixSearchKey" "DisplayName"
    ReadRegStr $WixPublisher HKLM "${WINDOWSUNINSTKEY}\$WixSearchKey" "Publisher"
    StrCmp "$WixDisplayName$WixPublisher" "${PRODUCTNAME}${MANUFACTURER}" 0 wix_loop
    ; Only installations that are uninstalled through `msiexec` were installed by WiX
    ReadRegStr $WixUninstallString HKLM "${WINDOWSUNINSTKEY}\$WixSearchKey" "UninstallString"
    ${StrCase} $WixUninstallString $WixUninstallString "L"
    ${StrLoc} $WixMsiexecOffset $WixUninstallString "msiexec" ">"
    StrCmp $WixMsiexecOffset 0 0 wix_loop_done
    StrCpy $WixSearchResult "${WINDOWSUNINSTKEY}\$WixSearchKey"
  wix_loop_done:
FunctionEnd

Function PageReinstall
  ; Uninstall previous WiX installation if exists
  Call FindWixInstall
  ${If} $WixSearchResult != ""
    StrCpy $WixUninstallKey "$WixSearchResult"
    Goto compare_version
  ${EndIf}

  ; Skip reinstall prompt on auto-upgrade (newer NSIS installer over existing NSIS install)
  ${If} $AutoUpgradeMode = 1
    Abort
  ${EndIf}

  ; Check if there is an existing installation, if not, abort the reinstall page
  ReadRegStr $ExistingUninstallKeyValue SHCTX "${UNINSTKEY}" ""
  ReadRegStr $ExistingUninstallString SHCTX "${UNINSTKEY}" "UninstallString"
  ${IfThen} "$ExistingUninstallKeyValue$ExistingUninstallString" == "" ${|} Abort ${|}

  ; Compare this installer version with the existing installation
  ; and modify the messages presented to the user accordingly
  compare_version:
  StrCpy $ExistingVersionKind "$(older)"
  ${If} $WixUninstallKey != ""
    ReadRegStr $ExistingVersion HKLM "$WixUninstallKey" "DisplayVersion"
  ${Else}
    ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
  ${EndIf}
  ${IfThen} $ExistingVersion == "" ${|} StrCpy $ExistingVersionKind "$(unknown)" ${|}
  ; TODO(v3): only kept for custom language files that interpolate `$R4`
  StrCpy $R4 "$ExistingVersionKind"

  nsis_tauri_utils::SemverCompare "${VERSION}" $ExistingVersion
  Pop $VersionCompareResult

  ; Read the install choice header through `$ChooseHowToInstallText` so a custom language
  ; file that only defines the misspelled `choowHowToInstall` still shows its own text
  ; TODO(v3): remove the `choowHowToInstall` fallback
  StrCpy $ChooseHowToInstallText "$(chooseHowToInstall)"
  ${IfThen} $ChooseHowToInstallText == "" ${|} StrCpy $ChooseHowToInstallText "$(choowHowToInstall)" ${|}

  ; Reinstalling the same version
  ${If} $VersionCompareResult = 0
    StrCpy $ReinstallMessage "$(alreadyInstalledLong)"
    StrCpy $ReinstallFirstOptionText "$(addOrReinstall)"
    StrCpy $ReinstallSecondOptionText "$(uninstallApp)"
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$(chooseMaintenanceOption)"
  ; Upgrading
  ${ElseIf} $VersionCompareResult = 1
    StrCpy $ReinstallMessage "$(olderOrUnknownVersionInstalled)"
    StrCpy $ReinstallFirstOptionText "$(uninstallBeforeInstalling)"
    StrCpy $ReinstallSecondOptionText "$(dontUninstall)"
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$ChooseHowToInstallText"
  ; Downgrading
  ${ElseIf} $VersionCompareResult = -1
    StrCpy $ReinstallMessage "$(newerVersionInstalled)"
    StrCpy $ReinstallFirstOptionText "$(uninstallBeforeInstalling)"
    !if "${ALLOWDOWNGRADES}" == "true"
      StrCpy $ReinstallSecondOptionText "$(dontUninstall)"
    !else
      StrCpy $ReinstallSecondOptionText "$(dontUninstallDowngrade)"
    !endif
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$ChooseHowToInstallText"
  ${Else}
    Abort
  ${EndIf}

  ; Skip showing the page if passive
  ${If} $PassiveMode = 1
    Call PageLeaveReinstall
  ${Else}
    nsDialogs::Create 1018
    Pop $ReinstallDialog
    ${IfThen} $(^RTL) = 1 ${|} nsDialogs::SetRTL $(^RTL) ${|}
    SetCtlColors $ReinstallDialog ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}

    ${NSD_CreateLabel} 0 0 100% 24u $ReinstallMessage
    Pop $ReinstallLabel
    SetCtlColors $ReinstallLabel ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}

    ${NSD_CreateRadioButton} 30u 50u -30u 8u $ReinstallFirstOptionText
    Pop $ReinstallFirstOption
    System::Call 'UXTHEME::SetWindowTheme(p $ReinstallFirstOption, w " ", w " ")'
    SetCtlColors $ReinstallFirstOption ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
    ${NSD_OnClick} $ReinstallFirstOption PageReinstallUpdateSelection

    ${NSD_CreateRadioButton} 30u 70u -30u 8u $ReinstallSecondOptionText
    Pop $ReinstallSecondOption
    System::Call 'UXTHEME::SetWindowTheme(p $ReinstallSecondOption, w " ", w " ")'
    SetCtlColors $ReinstallSecondOption ${TACTICA_TEXT_COLOR} ${TACTICA_BG_COLOR}
    ; Disable this radio button if downgrading and downgrades are disabled
    !if "${ALLOWDOWNGRADES}" == "false"
      ${IfThen} $VersionCompareResult = -1 ${|} EnableWindow $ReinstallSecondOption 0 ${|}
    !endif
    ${NSD_OnClick} $ReinstallSecondOption PageReinstallUpdateSelection

    ; Check the first radio button if this the first time
    ; we enter this page or if the second button wasn't
    ; selected the last time we were on this page
    ${If} $ReinstallPageCheck <> 2
      SendMessage $ReinstallFirstOption ${BM_SETCHECK} ${BST_CHECKED} 0
    ${Else}
      SendMessage $ReinstallSecondOption ${BM_SETCHECK} ${BST_CHECKED} 0
    ${EndIf}

    ${NSD_SetFocus} $ReinstallFirstOption
    nsDialogs::Show
  ${EndIf}
FunctionEnd

Function PageReinstallUpdateSelection
  ${NSD_GetState} $ReinstallFirstOption $ReinstallSelection
  ${If} $ReinstallSelection == ${BST_CHECKED}
    StrCpy $ReinstallPageCheck 1
  ${Else}
    StrCpy $ReinstallPageCheck 2
  ${EndIf}
FunctionEnd

Function PageLeaveReinstall
  ${NSD_GetState} $ReinstallFirstOption $ReinstallSelection

  ; If migrating from Wix, always uninstall
  ${If} $WixUninstallKey != ""
    Goto reinst_uninstall
  ${EndIf}

  ; In update mode, always proceeds without uninstalling
  ${If} $UpdateMode = 1
    Goto reinst_done
  ${EndIf}

  ${If} $VersionCompareResult = 0  ; Same version, proceed
    ${If} $ReinstallSelection = 1  ; User chose to add/reinstall
      Goto reinst_done
    ${Else}                        ; User chose to uninstall
      Goto reinst_uninstall
    ${EndIf}
  ${ElseIf} $VersionCompareResult = 1 ; Upgrading
    ${If} $ReinstallSelection = 1  ; User chose to uninstall
      Goto reinst_uninstall
    ${Else}
      Goto reinst_done             ; User chose NOT to uninstall
    ${EndIf}
  ${ElseIf} $VersionCompareResult = -1 ; Downgrading
    ${If} $ReinstallSelection = 1  ; User chose to uninstall
      Goto reinst_uninstall
    ${Else}
      Goto reinst_done             ; User chose NOT to uninstall
    ${EndIf}
  ${EndIf}

  reinst_uninstall:
    HideWindow
    ClearErrors

    ${If} $WixUninstallKey != ""
      ReadRegStr $UninstallCommand HKLM "$WixUninstallKey" "UninstallString"
      ExecWait '$UninstallCommand' $UninstallExitCode
    ${Else}
      Call GetPreviousInstallLocation
      ReadRegStr $UninstallCommand SHCTX "${UNINSTKEY}" "UninstallString"
      ${IfThen} $UpdateMode = 1 ${|} StrCpy $UninstallCommand "$UninstallCommand /UPDATE" ${|} ; append /UPDATE
      ${IfThen} $PassiveMode = 1 ${|} StrCpy $UninstallCommand "$UninstallCommand /P" ${|} ; append /P
      StrCpy $UninstallCommand "$UninstallCommand _?=$PreviousInstallDir" ; append uninstall directory
      ExecWait '$UninstallCommand' $UninstallExitCode
    ${EndIf}

    BringToFront

    ${IfThen} ${Errors} ${|} StrCpy $UninstallExitCode 2 ${|} ; ExecWait failed, set fake exit code

    ${If} $UninstallExitCode <> 0
    ${OrIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ; User cancelled wix uninstaller? return to select un/reinstall page
      ${If} $WixUninstallKey != ""
      ${AndIf} $UninstallExitCode = 1602
        Abort
      ${EndIf}

      ; User cancelled NSIS uninstaller? return to select un/reinstall page
      ${If} $UninstallExitCode = 1
        Abort
      ${EndIf}

      ; Other errors? show generic error message and return to select un/reinstall page
      MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
      Abort
    ${EndIf}

    ; The NSIS uninstaller was run in place (`_?=`), so it cannot delete itself
    ; and the install directory, clean them up here once the uninstall succeeded
    ; https://nsis.sourceforge.io/Docs/Chapter3.html#:~:text=path%20contains%20spaces.-,3.2.3%20Examples,-installer.exe%20/NCRC
    ${If} $WixUninstallKey == ""
    ${AndIf} $PreviousInstallDir != ""
      Delete "$PreviousInstallDir\uninstall.exe"
      RMDir "$PreviousInstallDir"
    ${EndIf}
  reinst_done:
FunctionEnd

Function .onInit
  ${GetParameters} $InstallerArgs
  ${GetOptions} $InstallerArgs "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $InstallerArgs "/NS" $NoShortcutMode
  ${IfNot} ${Errors}
    StrCpy $NoShortcutMode 1
  ${EndIf}

  ${GetOptions} $InstallerArgs "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  !if "${DISPLAYLANGUAGESELECTOR}" == "true"
    !insertmacro MUI_LANGDLL_DISPLAY
  !endif

  !insertmacro SetContext

  ${If} $INSTDIR != "${PLACEHOLDER_INSTALL_DIR}"
    ; Remember the install dir passed with `/D=`,
    ; `MULTIUSER_INIT` overwrites $INSTDIR when install mode is `both`
    StrCpy $CmdLineInstallDir $INSTDIR
  ${Else}
    ; Set default install location
    !if "${INSTALLMODE}" == "perMachine"
      ${If} ${RunningX64}
        !if "${ARCH}" == "x64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else if "${ARCH}" == "arm64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else
          StrCpy $INSTDIR "$PROGRAMFILES32\${PRODUCTNAME}"
        !endif
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
    !else if "${INSTALLMODE}" == "currentUser"
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
    !endif

    Call RestorePreviousInstallLocation
  ${EndIf}


  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_INIT
  !endif

  ; Abort downgrades if they are disabled, in the modes that skip the reinstall page choice:
  ; silent, passive and update
  !if "${ALLOWDOWNGRADES}" == "false"
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    ; Compare with the same installation the reinstall page would: a WiX one first
    Call FindWixInstall
    ${If} $WixSearchResult != ""
      ReadRegStr $ExistingVersion HKLM "$WixSearchResult" "DisplayVersion"
    ${Else}
      ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $ExistingVersion
    Pop $VersionCompareResult
    ; If downgrading
    ${If} $VersionCompareResult = -1
      ${If} ${Silent}
        !insertmacro WriteErrorToConsole "$(silentDowngrades)"
      ${Else}
        MessageBox MB_ICONSTOP "$(silentDowngrades)"
      ${EndIf}
      Abort
    ${EndIf}
  ${EndIf}
  !endif

  ; Detect an existing NSIS installation of an older version so upgrades
  ; (whether via in-app updater or manually double-clicking a newer setup.exe)
  ; skip Welcome, Reinstall, Directory, and Finish pages and jump straight
  ; to the dark slate progress-only InstFiles page.
  StrCpy $AutoUpgradeMode 0
  StrCpy $IsFreshInteractiveInstall 0
  ${IfNot} ${Silent}
    Call FindWixInstall
    ${If} $WixSearchResult == ""
      ReadRegStr $ExistingUninstallString SHCTX "${UNINSTKEY}" "UninstallString"
      ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
      ${If} $ExistingUninstallString != ""
      ${AndIf} $ExistingVersion != ""
        nsis_tauri_utils::SemverCompare "${VERSION}" $ExistingVersion
        Pop $VersionCompareResult
        ${If} $VersionCompareResult = 1
          StrCpy $AutoUpgradeMode 1
          StrCpy $UpdateMode 1
        ${EndIf}
      ${ElseIf} $PassiveMode <> 1
      ${AndIf} $UpdateMode <> 1
        StrCpy $IsFreshInteractiveInstall 1
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

; Sections run in the order they are declared,
; so this has to stay above `Section Install`
!include "webview2.nsh"

; Size of the installation in KB and the amount of files and directories
; it contains, only the size is used but `${GetSize}` needs all three
Var InstalledSize
Var InstalledFileCount
Var InstalledDirCount

Section Install
  SetOutPath $INSTDIR

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ; Copy main executable
  File "${MAINBINARYSRCPATH}"

  ; Copy resources
  {{#each resources_dirs}}
    CreateDirectory "$INSTDIR\\{{this}}"
  {{/each}}
  {{#each resources}}
    File /a "/oname={{this.[1]}}" "{{no-escape @key}}"
  {{/each}}

  ; Copy external binaries
  {{#each binaries}}
    File /a "/oname={{this}}" "{{no-escape @key}}"
  {{/each}}

  ; Create file associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      {{#with (association-description association.description ext) as |description| ~}}
         !insertmacro APP_ASSOCIATE "{{ext}}" "{{or association.name ext}}" "{{description}}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with ${PRODUCTNAME}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      {{/with}}
    {{/each}}
  {{/each}}

  ; Register deep links
  {{#each deep_link_protocols as |protocol| ~}}
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "URL Protocol" ""
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "" "URL:${BUNDLEID} protocol"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  {{/each}}

  ; Create uninstaller
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Save $INSTDIR in registry for future installations
  WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR

  !if "${INSTALLMODE}" == "both"
    ; Save install mode to be selected by default for the next installation such as updating
    ; or when uninstalling
    WriteRegStr SHCTX "${UNINSTKEY}" $MultiUser.InstallMode 1
  !endif

  ; Remove old main binary if it doesn't match new main binary name
  ReadRegStr $OldMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  ${If} $OldMainBinaryName != ""
  ${AndIf} $OldMainBinaryName != "${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\$OldMainBinaryName"
  ${EndIf}

  ; Save current MAINBINARYNAME for future updates
  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "${MAINBINARYNAME}.exe"

  ; Registry information for add/remove programs
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher" "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify" "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair" "1"

  ${GetSize} "$INSTDIR" "/M=uninstall.exe /S=0K /G=0" $InstalledSize $InstalledFileCount $InstalledDirCount
  IntOp $InstalledSize $InstalledSize + ${ESTIMATEDSIZE}
  IntFmt $InstalledSize "0x%08X" $InstalledSize
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$InstalledSize"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink" "${HOMEPAGE}"
  !endif

  ; Create start menu shortcut
  !insertmacro MUI_STARTMENU_WRITE_BEGIN Application
    Call CreateOrUpdateStartMenuShortcut
  !insertmacro MUI_STARTMENU_WRITE_END

  ; Create desktop shortcut automatically (wizard & finish page are skipped for minimal Discord-style flow)
  ${If} $NoShortcutMode <> 1
    Call CreateOrUpdateDesktopShortcut
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ; Always auto-close the minimal splash card once install/update finishes
  SetAutoClose true
SectionEnd

; Arguments passed with the `/ARGS` flag,
; forwarded to the app when it is started by the installer
Var LaunchArgs

Function .onInstSuccess
  ; Clean up GDI handles
  ${If} $SplashBitmapHandle <> 0
    System::Call 'gdi32::DeleteObject(p $SplashBitmapHandle)'
    StrCpy $SplashBitmapHandle 0
  ${EndIf}
  ${If} $SplashFontHandle <> 0
    System::Call 'gdi32::DeleteObject(p $SplashFontHandle)'
    StrCpy $SplashFontHandle 0
  ${EndIf}

  ; Check for `/R` flag in silent and passive installers
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    ${GetParameters} $InstallerArgs
    ${GetOptions} $InstallerArgs "/R" $LaunchArgs
    ${IfNot} ${Errors}
      ${GetOptions} $InstallerArgs "/ARGS" $LaunchArgs
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$LaunchArgs"
    ${EndIf}
  ; Auto-launch Tactica immediately after interactive install or upgrade (Discord-style)
  ${Else}
    ${GetParameters} $InstallerArgs
    ${GetOptions} $InstallerArgs "/ARGS" $LaunchArgs
    ${If} ${Errors}
      StrCpy $LaunchArgs ""
    ${EndIf}
    nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$LaunchArgs"
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro SetContext

  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_UNINIT
  !endif

  !insertmacro MUI_UNGETLANGUAGE

  ${un.GetParameters} $InstallerArgs
  ${GetOptions} $InstallerArgs "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}

  ${GetOptions} $InstallerArgs "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  ; Delete app data without user interaction (e.g. in silent or passive mode),
  ; also pre-checks the `Delete app data` check box in interactive mode
  ${GetOptions} $InstallerArgs "/DELETEAPPDATA" $DeleteAppDataCheckboxState
  ${IfNot} ${Errors}
    StrCpy $DeleteAppDataCheckboxState 1
  ${EndIf}
FunctionEnd

{{#if deep_link_protocols}}
; Command a deep link protocol is registered to open,
; used to check whether the protocol belongs to this app
Var DeepLinkCommand
{{/if}}

Section Uninstall

  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ; Delete the app directory and its content from disk
  ; Copy main executable
  Delete "$INSTDIR\${MAINBINARYNAME}.exe"

  ; Delete resources
  {{#each resources}}
    Delete "$INSTDIR\\{{this.[1]}}"
  {{/each}}

  ; Delete external binaries
  {{#each binaries}}
    Delete "$INSTDIR\\{{this}}"
  {{/each}}

  ; Delete app associations
  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      !insertmacro APP_UNASSOCIATE "{{ext}}" "{{or association.name ext}}"
    {{/each}}
  {{/each}}

  ; Delete deep links
  {{#each deep_link_protocols as |protocol| ~}}
    ReadRegStr $DeepLinkCommand SHCTX "Software\Classes\\{{protocol}}\shell\open\command" ""
    ${If} $DeepLinkCommand == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      DeleteRegKey SHCTX "Software\Classes\\{{protocol}}"
    ${EndIf}
  {{/each}}


  ; Delete uninstaller
  Delete "$INSTDIR\uninstall.exe"

  {{#each resources_ancestors}}
  RMDir /REBOOTOK "$INSTDIR\\{{this}}"
  {{/each}}
  RMDir "$INSTDIR"

  ; Remove shortcuts if not updating
  ${If} $UpdateMode <> 1
    !insertmacro DeleteAppUserModelId

    ; Remove start menu shortcut
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}

    ; Remove desktop shortcuts
    !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $ShortcutTargetMatches
    ${If} $ShortcutTargetMatches = 1
      !insertmacro UnpinShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}

  ; Remove registry information for add/remove programs
  !if "${INSTALLMODE}" == "both"
    DeleteRegKey SHCTX "${UNINSTKEY}"
  !else if "${INSTALLMODE}" == "perMachine"
    DeleteRegKey HKLM "${UNINSTKEY}"
  !else
    DeleteRegKey HKCU "${UNINSTKEY}"
  !endif

  ; Removes the Autostart entry for ${PRODUCTNAME} from the HKCU Run key if it exists.
  ; This ensures the program does not launch automatically after uninstallation if it exists.
  ; If it doesn't exist, it does nothing.
  ; We do this when not updating (to preserve the registry value on updates)
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}

  ; Delete app data if the checkbox is selected
  ; and if not updating
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    ; Clear the install location $INSTDIR from registry
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"

    ; Clear the install language from registry
    DeleteRegValue HKCU "${MANUPRODUCTKEY}" "Installer Language"
    DeleteRegKey /ifempty HKCU "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty HKCU "${MANUKEY}"

    SetShellVarContext current
    RmDir /r "$APPDATA\${BUNDLEID}"
    RmDir /r "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTUNINSTALL
    !insertmacro NSIS_HOOK_POSTUNINSTALL
  !endif

  ; Auto close if passive mode or updating
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    SetAutoClose true
  ${EndIf}
SectionEnd

!if "${INSTALLMODE}" == "both"
Function SetMultiUserInstallLocation
  ; MultiUser defaults to the installer's Program Files folder. Use the app's
  ; architecture when a native x64 installer contains a 32-bit application.
  !if "${ARCH}" == "x86"
    ${If} $MultiUser.InstallMode == "AllUsers"
      StrCpy $INSTDIR "$PROGRAMFILES32\${PRODUCTNAME}"
    ${EndIf}
  !endif

  Call RestorePreviousInstallLocation
FunctionEnd
!endif

Function RestorePreviousInstallLocation
  ; Install dir passed with `/D=` takes precedence
  ${If} $CmdLineInstallDir != ""
    StrCpy $INSTDIR $CmdLineInstallDir
    Return
  ${EndIf}

  Call GetPreviousInstallLocation
  StrCmp $PreviousInstallDir "" +2 0
    StrCpy $INSTDIR $PreviousInstallDir
FunctionEnd

Function GetPreviousInstallLocation
  ; The registered uninstaller path does not depend on the publisher, which may
  ; have changed since the previous installation. Strip its surrounding quotes.
  ReadRegStr $PreviousInstallDir SHCTX "${UNINSTKEY}" "UninstallString"
  StrCpy $PreviousInstallDir $PreviousInstallDir -1 1
  ${GetParent} $PreviousInstallDir $PreviousInstallDir
FunctionEnd

Function Skip
  Abort
FunctionEnd

Function SkipIfPassiveOrUpgrade
  ; Always skip classic wizard pages so normal installs, upgrades, and passive
  ; updates open straight into the frameless minimal Tactica splash card.
  Abort
FunctionEnd

Function un.SkipIfPassive
  ${IfThen} $PassiveMode = 1  ${|} Abort ${|}
FunctionEnd

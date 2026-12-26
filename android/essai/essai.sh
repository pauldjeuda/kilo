#!/usr/bin/env bash
# Dans un téléphone simulé : 1. vente complète avec la version d'essai ; 2. mise à jour depuis la 1.0.5 (si la vraie clé est là) ; 3. la version à publier parle au vrai Firebase.
set -uo pipefail
mkdir -p captures; ESSAYE=essai.apk; PUBLIE=android/app/build/outputs/apk/direct/release/app-direct-release.apk
suivre() { # le détail d'un échec reste dans la sortie
  for essai in 1 2; do
    "$HOME/.maestro/bin/maestro" test "android/essai/$1.yaml" && return 0
    echo "--- $1 : ce que montre l'écran (essai $essai)"; adb exec-out screencap -p > "captures/echec-$1-$essai.png"
    adb shell uiautomator dump /sdcard/e.xml >/dev/null 2>&1; adb shell cat /sdcard/e.xml | grep -oE '(text|content-desc)="[^"]{2,}"' | head -50
  done; return 1
}
adb install -r "$ESSAYE" || exit 1
adb shell settings put global hide_error_dialogs 1; sleep 45; adb logcat -c; code=0
suivre vente || code=1
adb uninstall cm.kilo.app
if [ -f ancienne.apk ]; then
  adb install ancienne.apk && suivre ancienne && adb install -r "$PUBLIE" && suivre mise-a-jour || code=1
else adb install "$PUBLIE" || exit 1; fi
suivre identite || code=1
echo "--- messages de l'application"; adb logcat -d | grep -E "Capacitor/Console|FATAL|cm.kilo.app.*(Exception|Error)" | grep -v "Finsky" | tail -40
if adb logcat -d | grep -A4 "FATAL EXCEPTION" | grep -q cm.kilo.app; then echo "L'application est tombée"; exit 1; fi
if adb shell run-as cm.kilo.app ls >/dev/null 2>&1; then echo "L'application est ouverte au débogage"; exit 1; fi
exit $code

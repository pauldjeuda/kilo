#!/usr/bin/env bash
# Installe la version « release » dans un téléphone simulé et suit une vente. Le détail d'un échec reste dans la sortie.
set -uo pipefail
adb install -r android/app/build/outputs/apk/direct/release/app-direct-release.apk || exit 1
adb shell settings put global hide_error_dialogs 1; mkdir -p captures; sleep 45; adb logcat -c; code=1
for essai in 1 2; do
  if "$HOME/.maestro/bin/maestro" test android/essai/vente.yaml; then code=0; break; fi
  echo "--- ce que montre l'écran (essai $essai)"; adb exec-out screencap -p > "captures/echec-$essai.png"
  adb shell uiautomator dump /sdcard/e.xml >/dev/null 2>&1; adb shell cat /sdcard/e.xml | grep -oE '(text|content-desc)="[^"]{2,}"' | head -50
done
echo "--- messages de l'application"; adb logcat -d | grep -E "Capacitor/Console|FATAL|cm.kilo.app.*(Exception|Error)" | grep -v "Finsky" | tail -40
if adb logcat -d | grep -A4 "FATAL EXCEPTION" | grep -q cm.kilo.app; then echo "L'application est tombée"; exit 1; fi
if adb shell run-as cm.kilo.app ls >/dev/null 2>&1; then echo "L'application est ouverte au débogage"; exit 1; fi
exit $code

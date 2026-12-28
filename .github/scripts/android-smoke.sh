#!/usr/bin/env bash
set -euo pipefail

dump_ui() {
  adb shell uiautomator dump /sdcard/window.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/window.xml > window.xml 2>/dev/null || true
}

APK="$(find apk -type f -name '*.apk' | head -n 1)"
if [ -z "$APK" ]; then
  echo "未找到 APK 产物"
  exit 1
fi

adb shell settings put global hide_error_dialogs 1
adb install -r "$APK"
adb shell am start -n com.zzz.tasknote/.MainActivity

login_visible=0
for _ in $(seq 1 45); do
  sleep 2
  dump_ui
  if grep -q "计划笔记" window.xml; then
    login_visible=1
    break
  fi
done

adb exec-out screencap -p > smoke-login.png || true
adb logcat -d -t 800 | tee logcat.txt | tail -n 120

if [ "$login_visible" != "1" ]; then
  echo "SMOKE_FAIL: 登录页未出现"
  exit 1
fi
if grep -q "FATAL EXCEPTION" logcat.txt; then
  echo "SMOKE_FAIL: Android 运行崩溃"
  exit 1
fi

echo "SMOKE_OK: 正式签名 APK 安装并启动，登录页可见"

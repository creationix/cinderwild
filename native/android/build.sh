#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=$PWD
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
bt=$sdk/build-tools/36.0.0
platform=$sdk/platforms/android-35/android.jar
out=${1:?Pass the absolute output directory containing web/}
export JAVA_TOOL_OPTIONS="-Xmx112m -XX:ActiveProcessorCount=1 -XX:+UseSerialGC"
cd "$(mktemp -d)"
mkdir -p res/drawable-nodpi res/drawable-xhdpi classes
cp "$root/../../icons/192.png" res/drawable-nodpi/icon.png
sips -s format png -z 360 640 "$root/../../landing/title-comet.webp" --out res/drawable-xhdpi/banner.png >/dev/null
"$bt/aapt2" compile --dir res -o res.zip
# The commit count orders builds, here and in the stores.
"$bt/aapt2" link --version-code "$(git -C "$root" rev-list --count HEAD)" --version-name 0.7 -o raw.apk -I "$platform" --manifest "$root/AndroidManifest.xml" -A "$out/web" res.zip
javac --release 11 -classpath "$platform" -d classes "$root/Main.java"
"$bt/d8" --thread-count 1 --lib "$platform" --min-api 26 --output . classes/com/creationix/cinderwild/*.class
zip -q raw.apk classes.dex
"$bt/zipalign" -f 4 raw.apk aligned.apk
# The key and its password stay on the Mac, outside the repository.
KEY_PASS=$(sed -n 's/^storePassword=//p' "$HOME/.android/cinderwild-key.properties")
export KEY_PASS
"$bt/apksigner" sign --ks "$HOME/.android/cinderwild-upload.jks" --ks-key-alias upload --ks-pass env:KEY_PASS --out "$out/Cinderwild.apk" aligned.apk
"$bt/apksigner" verify "$out/Cinderwild.apk"

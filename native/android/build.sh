#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=$PWD
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
bt=$sdk/build-tools/36.0.0
platform=$sdk/platforms/android-36/android.jar
out=${1:?Pass the absolute output directory containing web/}
export JAVA_TOOL_OPTIONS="-Xmx112m -XX:ActiveProcessorCount=1 -XX:+UseSerialGC"
cd "$(mktemp -d)"
mkdir -p res/drawable res/drawable-nodpi res/drawable-xhdpi classes
# Launchers cut their own shape out of a sky with the comet in the middle.
# A plain picture would be shrunk onto a white circle.
cp "$root/comet.png" res/drawable-nodpi/comet.png
cp "$root/icon.xml" "$root/night.xml" res/drawable/
sips -s format png -z 360 640 "$root/../../landing/title-comet.webp" --out res/drawable-xhdpi/banner.png >/dev/null
"$bt/aapt2" compile --dir res -o res.zip
# The commit count orders builds, here and in the stores.
link() {
  "$bt/aapt2" link --version-code "$(git -C "$root" rev-list --count HEAD)" --version-name 0.7 -I "$platform" --manifest "$root/AndroidManifest.xml" -A "$out/web" "$@" res.zip
}
link -o raw.apk
javac --release 11 -classpath "$platform" -d classes "$root/Main.java"
"$bt/d8" --thread-count 1 --lib "$platform" --min-api 26 --output . classes/com/creationix/cinderwild/*.class
zip -q raw.apk classes.dex
"$bt/zipalign" -f 4 raw.apk aligned.apk
# The key and its password stay on the Mac, outside the repository.
KEY_PASS=$(sed -n 's/^storePassword=//p' "$HOME/.android/cinderwild-key.properties")
export KEY_PASS
"$bt/apksigner" sign --ks "$HOME/.android/cinderwild-upload.jks" --ks-key-alias upload --ks-pass env:KEY_PASS --out "$out/Cinderwild.apk" aligned.apk
"$bt/apksigner" verify "$out/Cinderwild.apk"

# Google Play takes a bundle instead: the same files, laid out as one module.
# Its tool is bundletool: BUNDLETOOL's standalone jar, or the parts Gradle keeps.
bundletool=${BUNDLETOOL:-}
if [ -z "$bundletool" ]; then
  for part in com.android.tools.build/bundletool com.android.tools.build/aapt2-proto com.google.protobuf/protobuf-java \
    com.google.protobuf/protobuf-java-util com.google.guava/guava com.google.guava/failureaccess com.google.code.gson/gson \
    com.google.dagger/dagger javax.inject/javax.inject org.bitbucket.b_c/jose4j org.slf4j/slf4j-api; do
    jar=$(find "$HOME/.gradle/caches/modules-2/files-2.1/$part" -name '*.jar' ! -name '*-sources.jar' ! -name '*-android.jar' 2>/dev/null | sort -V | tail -1)
    bundletool=$bundletool:$jar
  done
fi
link --proto-format -o proto.apk
mkdir -p base/manifest base/dex
unzip -q proto.apk -d base
mv base/AndroidManifest.xml base/manifest/
cp classes.dex base/dex/
(cd base && zip -qr ../base.zip .)
rm -f "$out/Cinderwild.aab"
java -cp "$bundletool" com.android.tools.build.bundletool.BundleToolMain build-bundle --modules=base.zip --output="$out/Cinderwild.aab"
jarsigner -keystore "$HOME/.android/cinderwild-upload.jks" -storepass:env KEY_PASS -sigalg SHA256withRSA -digestalg SHA-256 "$out/Cinderwild.aab" upload >/dev/null
jarsigner -verify "$out/Cinderwild.aab" >/dev/null

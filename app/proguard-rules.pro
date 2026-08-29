# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.kts.

# Minification is off by default for this project (see build.gradle.kts),
# but these rules are kept here in case you turn it on later.

# Keep methods annotated with @JavascriptInterface — R8/ProGuard must not
# rename or strip these, or the web app's calls into AndroidSaver (used for
# exporting/saving sketches) will silently stop working.
-keepclassmembers class com.notebysebas.sketch3d.AndroidSaver {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface

# The video tools read their settings through reflection.
-keep class com.yausername.** { *; }
-keep class org.apache.commons.compress.archivers.zip.** { *; }
-dontwarn org.apache.commons.compress.**
# Our plugin is created by name from Rust, and Background is called by name.
-keep class app.baaz.dm.DevicePlugin { *; }
-keep class app.baaz.dm.Background { *; }
-keep @app.tauri.annotation.InvokeArg class app.baaz.dm.** { *; }

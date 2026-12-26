# Capacitor appelle les modules par leur nom : on ne les renomme pas.
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class cm.kilo.app.** { *; }
-keep class com.getcapacitor.community.database.sqlite.** { *; }
# Base chiffrée : la partie native cherche ces classes par leur nom.
-keep class net.sqlcipher.** { *; }
-keep class net.zetetic.** { *; }
-dontwarn org.apache.cordova.**
-dontwarn net.sqlcipher.**
-keepattributes *Annotation*, SourceFile, LineNumberTable
# Simples annotations de la bibliothèque de chiffrement, utiles à la compilation seulement.
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**

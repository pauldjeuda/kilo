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
# Fenêtre de connexion Google : le système cherche ces classes par leur nom.
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** { *; }
-keep class io.capawesome.capacitorjs.plugins.firebase.** { *; }
# Le module Firebase mentionne Facebook, que Kilo n'inclut pas.
-dontwarn com.facebook.**

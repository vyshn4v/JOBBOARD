-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
-keep,allowobfuscation,allowshrinking interface kotlinx.serialization.KSerializer
-keepclassmembers class kotlinx.serialization.json.** { *; }
-if @kotlinx.serialization.Serializable class **
-keepclassmembers class <1> {
    static <1>$Companion Companion;
}
-if @kotlinx.serialization.Serializable class ** {
    static **$* *;
}
-keepclassmembers class <2>$<3> {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.vyshnavpc.jobboard.data.dto.**$$serializer { *; }
-keepclassmembers class com.vyshnavpc.jobboard.data.dto.** {
    *** Companion;
}
-keepclasseswithmembers class com.vyshnavpc.jobboard.data.dto.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-keepclassmembers class com.google.crypto.tink.shaded.protobuf.** { *; }
-keep class com.google.crypto.tink.** { *; }

import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Collections;

/** apksig(구글 공식 서명 라이브러리)로 APK 서명 v2 (Android 7.0 이상) 후 검증 */
public class Sign {
    public static void main(String[] a) throws Exception {
        char[] pw = "android".toCharArray();
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (InputStream in = new FileInputStream(a[0])) { ks.load(in, pw); }
        PrivateKey key = (PrivateKey) ks.getKey("wavesim", pw);
        X509Certificate cert = (X509Certificate) ks.getCertificate("wavesim");
        ApkSigner.SignerConfig sc = new ApkSigner.SignerConfig.Builder("CERT", key, Collections.singletonList(cert)).build();
        new ApkSigner.Builder(Collections.singletonList(sc))
            .setInputApk(new File(a[1])).setOutputApk(new File(a[2]))
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setMinSdkVersion(24).setCreatedBy("wavesim").build().sign();
        ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[2])).build().verify();
        System.out.println("verified=" + r.isVerified() + " v1=" + r.isVerifiedUsingV1Scheme() + " v2=" + r.isVerifiedUsingV2Scheme());
        for (Object e : r.getErrors()) System.out.println("ERROR " + e);
        for (Object w : r.getWarnings()) System.out.println("WARN " + w);
        if (!r.isVerified()) System.exit(1);
    }
}

package cm.kilo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        Edition.modules(this);
        super.onCreate(savedInstanceState);
    }
}

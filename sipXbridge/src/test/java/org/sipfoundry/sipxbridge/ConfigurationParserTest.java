package org.sipfoundry.sipxbridge;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

import junit.framework.TestCase;

public class ConfigurationParserTest extends TestCase {
    public void testTlsClientAuthenticationTypeDefaultsToWant() throws Exception {
        assertEquals("Want", parseTlsClientAuthenticationType(null));
    }

    public void testParsesTlsClientAuthenticationType() throws Exception {
        assertEquals("Disabled", parseTlsClientAuthenticationType("Disabled"));
    }

    private String parseTlsClientAuthenticationType(String tlsClientAuthenticationType) throws Exception {
        String config = "<?xml version=\"1.0\" ?>"
                + "<sipxbridge-config xmlns=\"http://www.sipfoundry.org/sipX/schema/xml/sipxbridge-00-00\">"
                + "<bridge-configuration>"
                + "<external-address>127.0.0.1</external-address>"
                + "<local-address>127.0.0.1</local-address>"
                + "<sipx-proxy-domain>sipx.example.com</sipx-proxy-domain>"
                + (tlsClientAuthenticationType == null ? "" : "<tls-client-authentication-type>"
                        + tlsClientAuthenticationType + "</tls-client-authentication-type>")
                + "</bridge-configuration>"
                + "<itsp-account><itsp-proxy-domain>itsp.example.com</itsp-proxy-domain>"
                + "<use-global-addressing>false</use-global-addressing></itsp-account>"
                + "</sipxbridge-config>";
        File configFile = File.createTempFile("sipxbridge-config", ".xml");
        try {
            Files.write(configFile.toPath(), config.getBytes(StandardCharsets.UTF_8));
            AccountManagerImpl accountManager = new ConfigurationParser().createAccountManager(configFile.getPath());
            return accountManager.getBridgeConfiguration().getTlsClientAuthenticationType();
        } finally {
            Files.deleteIfExists(configFile.toPath());
        }
    }
}

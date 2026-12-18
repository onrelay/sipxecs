/*
 *
 *
 * Copyright (C) 2008 Pingtel Corp., certain elements licensed under a Contributor Agreement.
 * Contributors retain copyright to elements licensed under a Contributor Agreement.
 * Licensed to the User under the LGPL license.
 *
 *
 */
package org.sipfoundry.sipxconfig.bridge;

import static org.easymock.EasyMock.createMock;
import static org.easymock.EasyMock.expectLastCall;
import static org.easymock.EasyMock.replay;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.io.InputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

import junit.framework.JUnit4TestAdapter;

import org.apache.commons.io.IOUtils;
import org.easymock.EasyMock;
import org.junit.Before;
import org.junit.Test;
import org.sipfoundry.sipxconfig.address.Address;
import org.sipfoundry.sipxconfig.address.AddressManager;
import org.sipfoundry.sipxconfig.address.AddressType;
import org.sipfoundry.sipxconfig.address.AddressType.Protocol;
import org.sipfoundry.sipxconfig.commserver.Location;
import org.sipfoundry.sipxconfig.commserver.LocationsManager;
import org.sipfoundry.sipxconfig.device.DeviceDefaults;
import org.sipfoundry.sipxconfig.device.Profile;
import org.sipfoundry.sipxconfig.feature.FeatureManager;
import org.sipfoundry.sipxconfig.firewall.DefaultFirewallRule;
import org.sipfoundry.sipxconfig.firewall.FirewallRule.SystemId;
import org.sipfoundry.sipxconfig.gateway.Gateway.AddressTransport;
import org.sipfoundry.sipxconfig.gateway.GatewayContext;
import org.sipfoundry.sipxconfig.gateway.SipTrunk;
import org.sipfoundry.sipxconfig.phone.PhoneTestDriver;
import org.sipfoundry.sipxconfig.proxy.ProxyManager;
import org.sipfoundry.sipxconfig.proxy.ProxySettings;
import org.sipfoundry.sipxconfig.sbc.SbcDeviceManager;
import org.sipfoundry.sipxconfig.setting.ModelFilesContext;
import org.sipfoundry.sipxconfig.test.MemoryProfileLocation;
import org.sipfoundry.sipxconfig.test.TestHelper;

public class BridgeSbcTest {
    private BridgeSbc m_sbc;
    private SipTrunk m_sipTrunk;
    private MemoryProfileLocation m_location;

    public static junit.framework.Test suite() {
        return new JUnit4TestAdapter(BridgeSbcTest.class);
    }

    @Test
    public void testSipFirewallRulesUseConfiguredPorts() {
        FeatureManager featureManager = createMock(FeatureManager.class);
        EasyMock.expect(featureManager.getLocationsForEnabledFeature(BridgeSbcContext.FEATURE))
                .andReturn(Collections.singletonList(m_sbc.getLocation())).anyTimes();
        AddressManager addressManager = createMock(AddressManager.class);
        EasyMock.expect(addressManager.getFeatureManager()).andReturn(featureManager).anyTimes();
        SbcDeviceManager sbcDeviceManager = createMock(SbcDeviceManager.class);
        EasyMock.expect(sbcDeviceManager.getBridgeSbcs()).andReturn(Collections.singletonList(m_sbc)).anyTimes();
        replay(featureManager, addressManager, sbcDeviceManager);

        BridgeSbcContext context = new BridgeSbcContext();
        context.setSbcDeviceManager(sbcDeviceManager);
        Map<AddressType, DefaultFirewallRule> rules = new HashMap<AddressType, DefaultFirewallRule>();
        for (DefaultFirewallRule rule : context.getFirewallRules(null)) {
            rules.put(rule.getAddressType(), rule);
        }

        AddressType[] types = {BridgeSbcContext.INTERNAL_SIP_ADDRESS, BridgeSbcContext.INTERNAL_SIP_UDP_ADDRESS,
                BridgeSbcContext.EXTERNAL_SIP_ADDRESS, BridgeSbcContext.EXTERNAL_SIP_UDP_ADDRESS};
        for (int index = 0; index < types.length; index++) {
            AddressType type = types[index];
            assertNotNull(rules.get(type));
            assertEquals(index % 2 == 0 ? Protocol.tcp : Protocol.udp, type.getProtocol());
            assertEquals(index < 2 ? SystemId.CLUSTER : SystemId.PUBLIC, rules.get(type).getSystemId());
            assertEquals(index >= 2, type.isExternalSip());
            Address address = context.getAvailableAddresses(addressManager, type, null).iterator().next();
            assertEquals(index < 2 ? 5090 : 5080, address.getPort());
            assertTrue(type.equals(address.getType()));
        }
        EasyMock.verify(featureManager, addressManager, sbcDeviceManager);
    }

    @Before
    public void setUp() throws Exception {
        ProxySettings proxySettings = new ProxySettings();
        proxySettings.setModelFilesContext(TestHelper.getModelFilesContext());
        ProxyManager mgr = EasyMock.createMock(ProxyManager.class);
        mgr.getSettings();
        EasyMock.expectLastCall().andReturn(proxySettings).anyTimes();
        EasyMock.replay(mgr);

        ModelFilesContext modelFilesContext = TestHelper.getModelFilesContext();
        DeviceDefaults deviceDefaults = PhoneTestDriver.getDeviceDefaults();

        m_sbc = new BridgeSbc();
        m_location = TestHelper.setVelocityProfileGenerator(m_sbc, TestHelper.getSystemEtcDir());

        LocationsManager locationsManager = createMock(LocationsManager.class);
        locationsManager.getLocationByAddress("192.168.5.240");
        Location location = new Location();
        location.setUniqueId();
        location.setAddress("98.65.1.5");
        location.setFqdn("sipx.example.org");
        location.setPublicAddress("192.168.5.240");
        expectLastCall().andReturn(location);
        replay(locationsManager);

        m_sbc.setLocationsManager(locationsManager);
        m_sbc.setLocation(location);
        m_sbc.setDefaults(deviceDefaults);
        m_sbc.setModelFilesContext(modelFilesContext);

        m_sbc.setSerialNumber("001122334455");

        m_sbc.setAddress("192.168.5.240");
        m_sbc.setPort(5090);
        m_sbc.setSettingValue("bridge-configuration/global-port", "5060");
        m_sbc.setSettingValue("bridge-configuration/external-port", "5080");
        m_sbc.setSettingValue("bridge-configuration/route-inbound-calls-to-extension", "operator");
        m_sbc.setSettingValue("bridge-configuration/log-directory", "/var/log/sipxpbx/");

        m_sipTrunk = new SipTrunk();
        m_sipTrunk.setDefaults(deviceDefaults);
        m_sipTrunk.setModelFilesContext(modelFilesContext);
        m_sipTrunk.setSbcDevice(m_sbc);
        m_sipTrunk.setAddress("itsp.example.com");
        m_sipTrunk.setAddressPort(5061);
        m_sipTrunk.setAddressTransport(AddressTransport.UDP);
        //m_sipTrunk.setSettingValue("itsp-account/sipxecs-lineids", "<sipxecs-lineid>1</sipxecs-lineid>");
        m_sipTrunk.setUniqueId(1);
        m_sipTrunk.setSettingValue("itsp-account/user-name", "juser");
        m_sipTrunk.setSettingValue("itsp-account/password", "1234");
        m_sipTrunk.setSettingValue("itsp-account/itsp-registrar-address", "10.1.1.1");
        m_sipTrunk.setSettingValue("itsp-account/itsp-registrar-listening-port", "5071");

        GatewayContext gatewayContext = createMock(GatewayContext.class);
        gatewayContext.getGatewayByType(SipTrunk.class);
        expectLastCall().andReturn(Arrays.asList(m_sipTrunk)).anyTimes();
        replay(gatewayContext);

        m_sbc.setGatewayContext(gatewayContext);
    }

    @Test
    public void testGenerateConfig() throws Exception {
        // add ITSP authentication user name
        m_sipTrunk.setSettingValue("itsp-account/authentication-user-name", "anuser");
        // Use default asserted identity and set default proxy domain
        m_sipTrunk.setSettingValue("itsp-account/default-asserted-identity", "true");
        m_sipTrunk.setSettingValue("itsp-account/is-user-phone", "true");
        m_sipTrunk.setEnabled(true);

        Profile[] profileTypes = m_sbc.getProfileTypes();
        assertEquals(1, profileTypes.length);

        Profile profile = profileTypes[0];
        profile.generate(m_sbc, m_location);

        String actual = m_location.toString();
        InputStream expectedConfig = getClass().getResourceAsStream("sipxbridge.xml");
        assertNotNull(expectedConfig);
        String expected = IOUtils.toString(expectedConfig);
        assertEquals(expected, actual);
    }

    @Test
    public void testOverrideDefaultAssertedIdentity() throws Exception {
        // Override the default asserted identity
        m_sipTrunk.setSettingValue("itsp-account/default-asserted-identity", "false");
        m_sipTrunk.setSettingValue("itsp-account/asserted-identity", "juser@itsp.example.com");
        m_sipTrunk.setSettingValue("itsp-account/is-user-phone", "false");
        m_sbc.setSettingValue("bridge-configuration/tls-client-authentication-type", "Disabled");

        Profile[] profileTypes = m_sbc.getProfileTypes();
        assertEquals(1, profileTypes.length);

        Profile profile = profileTypes[0];
        profile.generate(m_sbc, m_location);

        String actual = m_location.toString();
        InputStream expectedConfig = getClass().getResourceAsStream("sipxbridge.test.xml");
        assertNotNull(expectedConfig);
        String expected = IOUtils.toString(expectedConfig);
        assertEquals(expected, actual);
    }
}

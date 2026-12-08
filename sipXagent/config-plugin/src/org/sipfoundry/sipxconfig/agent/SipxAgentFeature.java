package org.sipfoundry.sipxconfig.agent;

import org.sipfoundry.sipxconfig.feature.LocationFeature;

public final class SipxAgentFeature {

    public static final String FEATURE_ID = "sipxagent";

    public static final LocationFeature FEATURE = new LocationFeature(FEATURE_ID);

    private SipxAgentFeature() {
    }
}

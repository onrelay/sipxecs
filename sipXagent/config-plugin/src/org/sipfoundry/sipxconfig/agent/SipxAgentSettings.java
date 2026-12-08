package org.sipfoundry.sipxconfig.agent;

import java.util.Collection;
import java.util.Collections;

import org.sipfoundry.sipxconfig.cfgmgt.DeployConfigOnEdit;
import org.sipfoundry.sipxconfig.feature.Feature;
import org.sipfoundry.sipxconfig.setting.PersistableSettings;
import org.sipfoundry.sipxconfig.setting.Setting;

public class SipxAgentSettings extends PersistableSettings implements DeployConfigOnEdit {

    private static final String BEAN_NAME = "sipxAgentSettings";

    @Override
    public Collection<Feature> getAffectedFeaturesOnChange() {
        return Collections.singleton((Feature) SipxAgentFeature.FEATURE);
    }

    @Override
    public String getBeanName() {
        return BEAN_NAME;
    }

    @Override
    public String getBeanId() {
        return BEAN_NAME;
    }

    @Override
    protected Setting loadSettings() {
        return getModelFilesContext().loadModelFile("sipxagent/sipxagent.xml");
    }
}

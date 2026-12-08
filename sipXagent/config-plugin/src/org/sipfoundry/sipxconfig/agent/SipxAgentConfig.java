package org.sipfoundry.sipxconfig.agent;

import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.io.Writer;
import java.util.Set;

import org.sipfoundry.sipxconfig.cfgmgt.ConfigManager;
import org.sipfoundry.sipxconfig.cfgmgt.ConfigProvider;
import org.sipfoundry.sipxconfig.cfgmgt.ConfigRequest;
import org.sipfoundry.sipxconfig.cfgmgt.ConfigUtils;
import org.sipfoundry.sipxconfig.commserver.Location;
import org.sipfoundry.sipxconfig.setting.BeanWithSettingsDao;

public class SipxAgentConfig implements ConfigProvider {

    private BeanWithSettingsDao<SipxAgentSettings> settingsDao;

    public void setSettingsDao(BeanWithSettingsDao<SipxAgentSettings> settingsDao) {
        this.settingsDao = settingsDao;
    }

    @Override
    public void replicate(ConfigManager manager, ConfigRequest request) throws IOException {
        if( !request.applies(SipxAgentFeature.FEATURE) ) {
            return;
        }

        Set<Location> locations = request.locations(manager);
        for( Location location : locations ) {
            boolean enabled = manager.getFeatureManager().isFeatureEnabled(SipxAgentFeature.FEATURE, location);
            File dir = manager.getLocationDataDirectory(location);
            ConfigUtils.enableCfengineClass(dir, "sipxagent.cfdat", enabled, "sipxagent");

            if( !enabled ) {
                continue;
            }

            SipxAgentSettings settings = settingsDao.findOrCreateOne();
            File file = new File(dir, "sipxagent.json");
            try( Writer writer = new FileWriter(file) ) {
                writer.write("{\"enabled\": ");
                writer.write(settings.getSettingTypedValue("general/enabled").toString());
                writer.write("}\n");
            }
        }
    }
}

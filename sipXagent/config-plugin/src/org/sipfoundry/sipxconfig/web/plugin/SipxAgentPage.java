package org.sipfoundry.sipxconfig.web.plugin;

import org.apache.tapestry.annotations.Bean;
import org.apache.tapestry.annotations.InjectObject;
import org.apache.tapestry.event.PageBeginRenderListener;
import org.apache.tapestry.event.PageEvent;
import org.sipfoundry.sipxconfig.agent.SipxAgentSettings;
import org.sipfoundry.sipxconfig.components.PageWithCallback;
import org.sipfoundry.sipxconfig.components.SipxValidationDelegate;
import org.sipfoundry.sipxconfig.setting.BeanWithSettingsDao;

public abstract class SipxAgentPage extends PageWithCallback implements PageBeginRenderListener {

    public static final String PAGE = "plugin/SipxAgentPage";

    public abstract SipxAgentSettings getSettings();

    public abstract void setSettings( SipxAgentSettings settings );

    @InjectObject("spring:sipxAgentSettingsDao")
    public abstract BeanWithSettingsDao<SipxAgentSettings> getSettingsDao();

    @Bean
    public abstract SipxValidationDelegate getValidator();

    @Override
    public void pageBeginRender( PageEvent event ) {
        if( getSettings() == null ) {
            setSettings( getSettingsDao().findOrCreateOne() );
        }
    }

    public void saveSettings() {
        if( getSettings() != null ) {
            getSettingsDao().upsert( getSettings() );
        }
    }
}

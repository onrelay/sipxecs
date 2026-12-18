/*
 * Copyright (C) 2007 Pingtel Corp., certain elements licensed under a Contributor Agreement.
 * Contributors retain copyright to elements licensed under a Contributor Agreement.
 * Licensed to the User under the LGPL license.
 */
package org.sipfoundry.sipxconfig.site.setting;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import junit.framework.TestCase;

import org.apache.tapestry.IBeanProvider;
import org.apache.tapestry.test.Creator;
import org.easymock.EasyMock;
import org.sipfoundry.sipxconfig.common.ScheduledDay;
import org.sipfoundry.sipxconfig.components.SipxValidationDelegate;
import org.sipfoundry.sipxconfig.dialplan.attendant.ScheduledAttendant;
import org.sipfoundry.sipxconfig.dialplan.attendant.WorkingHours;
import org.sipfoundry.sipxconfig.forwarding.ForwardingContext;
import org.sipfoundry.sipxconfig.forwarding.GeneralSchedule;
import org.sipfoundry.sipxconfig.site.UserSession;

public class EditScheduleTest extends TestCase {
    public void testNewAndEditClearPreviousSchedule() {
        EditSchedule page = (EditSchedule) new Creator().newInstance(EditSchedule.class);
        page.setSchedule(new GeneralSchedule());
        page.setWorkingHours(new ArrayList<WorkingHours>());

        page.newSchedule("general_sch", null, "returnPage");
        assertNull(page.getSchedule());
        assertNull(page.getWorkingHours());

        page.setSchedule(new GeneralSchedule());
        page.setWorkingHours(new ArrayList<WorkingHours>());
        page.editSchedule(42, "returnPage");
        assertNull(page.getSchedule());
        assertNull(page.getWorkingHours());
        assertEquals(Integer.valueOf(42), page.getScheduleId());
    }

    public void testRenderInitializesUserAndPreservesWorkingHours() {
        UserSession userSession = new UserSession() {
            @Override
            public Integer getUserId() {
                return 42;
            }
        };

        Map<String, Object> properties = new HashMap<String, Object>();
        properties.put("userSession", userSession);
        EditSchedule page = (EditSchedule) new Creator().newInstance(EditSchedule.class, properties);
        page.setReturnPage("returnPage");
        List<WorkingHours> workingHours = new ArrayList<WorkingHours>();
        page.setWorkingHours(workingHours);

        page.pageBeginRender(null);
        assertEquals(Integer.valueOf(42), page.getUserId());
        assertSame(workingHours, page.getWorkingHours());
    }

    public void testCommitReloadsSavedSchedule() {
        GeneralSchedule schedule = new GeneralSchedule();
        schedule.setScheduledAttendant(new ScheduledAttendant());
        WorkingHours workingHours = new WorkingHours();
        workingHours.setDay(ScheduledDay.MONDAY);

        GeneralSchedule savedSchedule = new GeneralSchedule();
        savedSchedule.setUniqueId(42);
        savedSchedule.setScheduledAttendant(new ScheduledAttendant());
        ForwardingContext forwardingContext = EasyMock.createMock(ForwardingContext.class);
        forwardingContext.saveSchedule(schedule);
        EasyMock.expectLastCall().andAnswer(() -> {
            schedule.setUniqueId(42);
            return null;
        });
        EasyMock.expect(forwardingContext.getScheduleById(42)).andReturn(savedSchedule);

        IBeanProvider beanProvider = EasyMock.createMock(IBeanProvider.class);
        EasyMock.expect(beanProvider.canProvideBean("validator")).andReturn(true);
        EasyMock.expect(beanProvider.getBean("validator")).andReturn(new SipxValidationDelegate());
        EasyMock.replay(forwardingContext, beanProvider);

        Map<String, Object> properties = new HashMap<String, Object>();
        properties.put("forwardingContext", forwardingContext);
        TestEditSchedule page = (TestEditSchedule) new Creator().newInstance(TestEditSchedule.class, properties);
        page.setBeanProvider(beanProvider);
        page.setSchedule(schedule);
        page.setWorkingHours(Collections.singletonList(workingHours));
        page.commit();

        assertEquals(Integer.valueOf(42), page.getScheduleId());
        assertSame(savedSchedule, page.getSchedule());
        assertSame(savedSchedule.getScheduledAttendant().getWorkingHours(), page.getWorkingHours());
        EasyMock.verify(forwardingContext, beanProvider);
    }

    public abstract static class TestEditSchedule extends EditSchedule {
        private IBeanProvider m_beanProvider;

        public void setBeanProvider(IBeanProvider beanProvider) {
            m_beanProvider = beanProvider;
        }

        @Override
        public IBeanProvider getBeans() {
            return m_beanProvider;
        }
    }
}

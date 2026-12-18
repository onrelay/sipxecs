/*
 *
 *
 * Copyright (C) 2007 Pingtel Corp., certain elements licensed under a Contributor Agreement.
 * Contributors retain copyright to elements licensed under a Contributor Agreement.
 * Licensed to the User under the LGPL license.
 *
 * $
 */
package org.sipfoundry.sipxconfig.site.setting;

import java.util.ArrayList;
import java.util.List;

import org.apache.tapestry.annotations.InjectObject;
import org.apache.tapestry.annotations.Persist;
import org.apache.tapestry.event.PageEvent;
import org.sipfoundry.sipxconfig.components.TapestryUtils;
import org.sipfoundry.sipxconfig.dialplan.attendant.ScheduledAttendant;
import org.sipfoundry.sipxconfig.dialplan.attendant.WorkingHours;
import org.sipfoundry.sipxconfig.forwarding.FeatureSchedule;
import org.sipfoundry.sipxconfig.forwarding.ForwardingContext;
import org.sipfoundry.sipxconfig.forwarding.GeneralSchedule;
import org.sipfoundry.sipxconfig.forwarding.Schedule;
import org.sipfoundry.sipxconfig.forwarding.UserGroupSchedule;
import org.sipfoundry.sipxconfig.forwarding.UserSchedule;
import org.sipfoundry.sipxconfig.setting.Group;
import org.sipfoundry.sipxconfig.site.user_portal.UserBasePage;

public abstract class EditSchedule extends UserBasePage {

    public static final String PAGE = "setting/EditSchedule";
    private static final String ACTION_ADD = "add";
    private static final String CLIENT = "client";

    @InjectObject(value = "spring:forwardingContext")
    public abstract ForwardingContext getForwardingContext();

    @Persist(value = "session")
    public abstract String getResource();

    public abstract void setResource(String resourceId);

    @Persist(value = "session")
    public abstract String getFeatureId();

    public abstract void setFeatureId(String featureId);

    @Persist(value = "session")
    public abstract Schedule getSchedule();

    public abstract void setSchedule(Schedule schedule);

    @Persist(value = CLIENT)
    public abstract Integer getScheduleId();

    public abstract void setScheduleId(Integer groupId);

    public abstract WorkingHours getWorkingHour();

    public abstract void setWorkingHour(WorkingHours workingHoursItem);

    @Persist(value = "session")
    public abstract List<WorkingHours> getWorkingHours();

    public abstract void setWorkingHours(List<WorkingHours> workingHours);

    public abstract int getIndex();

    public abstract String getAction();

    public abstract Group getUserGroup();

    public abstract void setUserGroup(Group userGroup);

    @Override
    public void pageBeginRender(PageEvent event) {
        super.pageBeginRender(event);

        if (getWorkingHours() != null) {
            return;
        }

        List<WorkingHours> workingHours = null;
        Schedule schedule = null;
        if (getScheduleId() != null) {
            schedule = getForwardingContext().getScheduleById(getScheduleId());
            workingHours = schedule.getScheduledAttendant().getWorkingHours();
        } else {
            if (getResource().equals("usr_sch")) {
                schedule = new UserSchedule();
                schedule.setUser(getUser());
            } else if (getResource().equals("usrGroup_sch")) {
                schedule = new UserGroupSchedule();
                schedule.setUserGroup(getUserGroup());
            } else if (getResource().equals("general_sch")) {
                schedule = new GeneralSchedule();
            } else if (getResource().equals("feature_sch")) {
                schedule = new FeatureSchedule();
                ((FeatureSchedule) schedule).setFeatureId(getFeatureId());
            }
            ScheduledAttendant scheduledAttendant = new ScheduledAttendant();
            workingHours = new ArrayList<WorkingHours>();
            scheduledAttendant.replaceWorkingHours(workingHours);
            schedule.setScheduledAttendant(scheduledAttendant);
        }
        setSchedule(schedule);
        setWorkingHours(workingHours);
    }

    public void newSchedule(String resourceId, String featureId, String returnPage) {
        setSchedule(null);
        setWorkingHours(null);
        setResource(resourceId);
        setFeatureId(featureId);
        setScheduleId(null);
        setReturnPage(returnPage);
    }

    public void editSchedule(Integer scheduleId, String returnPage) {
        setSchedule(null);
        setWorkingHours(null);
        setResource(null);
        setFeatureId(null);
        setScheduleId(scheduleId);
        setReturnPage(returnPage);
    }

    public void submit() {
        if (!TapestryUtils.isValid(this)) {
            // do nothing on errors
            return;
        }
        if (ACTION_ADD.equals(getAction())) {
            List<WorkingHours> workingHours = getWorkingHours();
            List<WorkingHours> newWorkingHours = new ArrayList<WorkingHours>();
            for (int i = 0; i < workingHours.size(); i++) {
                newWorkingHours.add(workingHours.get(i));
            }
            newWorkingHours.add(new WorkingHours());
            setWorkingHours(newWorkingHours);
        }
    }

    public void commit() {
        if (!TapestryUtils.isValid(this)) {
            // do nothing on errors
            return;
        }

        Schedule schedule = getSchedule();
        ScheduledAttendant scheduledAttendant = schedule.getScheduledAttendant();
        scheduledAttendant.replaceWorkingHours(getWorkingHours());
        schedule.checkForValidSchedule();
        getForwardingContext().saveSchedule(schedule);
        setScheduleId(schedule.getId());
        Schedule savedSchedule = getForwardingContext().getScheduleById(getScheduleId());
        setSchedule(savedSchedule);
        setWorkingHours(savedSchedule.getScheduledAttendant().getWorkingHours());
    }

    public void deletePeriod(int position) {
        List<WorkingHours> workingHours = getWorkingHours();
        List<WorkingHours> newWorkingHours = new ArrayList<WorkingHours>();
        for (int i = 0; i < workingHours.size(); i++) {
            newWorkingHours.add(workingHours.get(i));
        }
        newWorkingHours.remove(position);
        setWorkingHours(newWorkingHours);
    }
}

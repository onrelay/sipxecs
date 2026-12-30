/**
 *
 *
 * Copyright (c) 2026 sipXcom contributors. All rights reserved.
 *
 * This software is free software; you can redistribute it and/or modify it under
 * the terms of the Affero General Public License (AGPL) as published by the
 * Free Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This software is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
 * FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more
 * details.
 */
package org.sipfoundry.sipxconfig.vm;

import static org.easymock.EasyMock.createMock;
import static org.easymock.EasyMock.expect;
import static org.easymock.EasyMock.replay;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.util.Collections;
import java.util.List;
import java.util.TimeZone;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import junit.framework.TestCase;

import org.sipfoundry.sipxconfig.address.Address;
import org.sipfoundry.sipxconfig.address.AddressManager;
import org.sipfoundry.sipxconfig.common.CoreContext;
import org.sipfoundry.sipxconfig.common.User;
import org.sipfoundry.sipxconfig.ivr.Ivr;
import org.springframework.web.client.RestTemplate;
import org.springframework.xml.xpath.Jaxp13XPathTemplate;

public class RemoteMailboxManagerImplTest extends TestCase {
    private static final String RESPONSE = "<messages><message id=\"00000001\" heard=\"false\" duration=\"7\""
            + " received=\"1700000000000\" subject=\"Voice Message\" contentlength=\"100\"/></messages>";

    private HttpServer m_server;

    @Override
    protected void setUp() throws IOException {
        m_server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        m_server.createContext("/mailbox/200/inbox", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                byte[] body = RESPONSE.getBytes("ISO-8859-1");
                exchange.getResponseHeaders().set("Content-Type", "text/xml;charset=iso-8859-1");
                exchange.sendResponseHeaders(200, body.length);
                OutputStream out = exchange.getResponseBody();
                out.write(body);
                out.close();
            }
        });
        m_server.start();
    }

    @Override
    protected void tearDown() {
        m_server.stop(0);
    }

    public void testGetVoicemailFromXmlResponse() {
        AddressManager addressManager = createMock(AddressManager.class);
        expect(addressManager.getAddresses(Ivr.REST_API)).andReturn(
                Collections.singletonList(new Address(Ivr.REST_API, "127.0.0.1", m_server.getAddress().getPort())));
        User user = new User() {
            @Override
            public TimeZone getTimezone() {
                return TimeZone.getTimeZone("UTC");
            }
        };
        CoreContext coreContext = createMock(CoreContext.class);
        expect(coreContext.loadUserByUserName("200")).andReturn(user);
        replay(addressManager, coreContext);

        RemoteMailboxManagerImpl mailboxManager = new RemoteMailboxManagerImpl();
        mailboxManager.setAddressManager(addressManager);
        mailboxManager.setCoreContext(coreContext);
        mailboxManager.setXpathTemplate(new Jaxp13XPathTemplate());
        mailboxManager.setRestTemplate(new RestTemplate());

        List<Voicemail> voicemails = mailboxManager.getVoicemail("200", "inbox");

        assertEquals(1, voicemails.size());
        assertEquals("00000001", voicemails.get(0).getMessageId());
        assertEquals("Voice Message", voicemails.get(0).getSubject());
    }
}

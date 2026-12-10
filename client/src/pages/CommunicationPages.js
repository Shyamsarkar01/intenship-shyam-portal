import React, { useEffect, useState } from "react";
import { io } from "socket.io-client";
import api from "../services/api";

export default function CommunicationPage() {
  const [tab, setTab] = useState("Messages");
  const [recipientId, setRecipientId] = useState("");
  const [messageText, setMessageText] = useState("");
  const [messages, setMessages] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [ticket, setTicket] = useState({ subject: "", category: "other", message: "", priority: "normal" });
  const [socketStatus, setSocketStatus] = useState("Connecting...");

  useEffect(() => {
    const token = localStorage.getItem("career_hub_token");
    const socket = io(process.env.REACT_APP_API_URL?.replace(/\/api$/, "") || "http://localhost:5000", {
      auth: { token }
    });
    socket.on("connect", () => setSocketStatus("Connected"));
    socket.on("disconnect", () => setSocketStatus("Disconnected"));
    socket.on("message", (message) => setMessages((items) => [...items, message]));
    socket.on("notification", (notification) => setNotifications((items) => [notification, ...items]));
    api.get("/profiles/candidate/notifications").then(({ data }) => setNotifications(data.data.notifications || [])).catch(() => {});
    api.get("/communications/announcements").then(({ data }) => setAnnouncements(data.data.announcements || [])).catch(() => {});
    api.get("/communications/support-tickets/mine").then(({ data }) => setTickets(data.data.tickets || [])).catch(() => {});
    return () => socket.disconnect();
  }, []);

  const loadMessages = async (event) => {
    event.preventDefault();
    if (!recipientId) return;
    const { data } = await api.get(`/communications/messages/${recipientId}`);
    setMessages(data.data.messages || []);
  };
  const sendMessage = async (event) => {
    event.preventDefault();
    if (!recipientId || !messageText) return;
    await api.post("/communications/messages", { recipientId, text: messageText });
    setMessageText("");
    await loadMessages({ preventDefault: () => {} });
  };
  const submitTicket = async (event) => {
    event.preventDefault();
    await api.post("/communications/support-tickets", ticket);
    setTicket({ subject: "", category: "other", message: "", priority: "normal" });
    const { data } = await api.get("/communications/support-tickets/mine");
    setTickets(data.data.tickets || []);
  };
  const openWhatsApp = async () => {
    const { data } = await api.get("/communications/whatsapp-enquiry");
    if (data.data.url) window.open(data.data.url, "_blank");
  };

  return (
    <main className="profile-page">
      <div className="profile-heading"><div><span>COMMUNICATION CENTER</span><h1>Messages and Support</h1></div><span className="profile-completion">Socket: {socketStatus}</span></div>
      <div className="filter-bar"><button onClick={() => setTab("Messages")}>Messages</button><button onClick={() => setTab("Notifications")}>Notifications</button><button onClick={() => setTab("Announcements")}>Announcements</button><button onClick={() => setTab("Support")}>Support</button></div>
      {tab === "Messages" && <div className="profile-form"><form className="manager-form" onSubmit={sendMessage}><h2>Direct message</h2><input required placeholder="Recipient user ID" value={recipientId} onChange={(event) => setRecipientId(event.target.value)} /><button type="button" onClick={loadMessages}>Load conversation</button><textarea placeholder="Message" value={messageText} onChange={(event) => setMessageText(event.target.value)} /><button type="submit">Send message</button></form><div className="company-table-wrap">{messages.map((message) => <p key={message._id || `${message.senderId}-${message.sentAt}`}><strong>{message.sender?.name || "User"}:</strong> {message.text || ""}</p>)}</div></div>}
      {tab === "Notifications" && <div className="company-table-wrap">{notifications.length ? notifications.map((notification) => <p key={notification._id}><strong>{notification.title}</strong> - {notification.message}</p>) : <p>No notifications.</p>}</div>}
      {tab === "Announcements" && <div className="company-table-wrap">{announcements.length ? announcements.map((announcement) => <article className="course-module" key={announcement._id}><h2>{announcement.title}</h2><p>{announcement.message}</p></article>) : <p>No announcements.</p>}</div>}
      {tab === "Support" && <><form className="profile-form" onSubmit={submitTicket}><section><h2>Create support ticket</h2><label>Subject<input required value={ticket.subject} onChange={(event) => setTicket({ ...ticket, subject: event.target.value })} /></label><label>Category<select value={ticket.category} onChange={(event) => setTicket({ ...ticket, category: event.target.value })}><option>account</option><option>payment</option><option>application</option><option>course</option><option>technical</option><option>other</option></select></label><label>Priority<select value={ticket.priority} onChange={(event) => setTicket({ ...ticket, priority: event.target.value })}><option>low</option><option>normal</option><option>high</option><option>urgent</option></select></label><label>Message<textarea required value={ticket.message} onChange={(event) => setTicket({ ...ticket, message: event.target.value })} /></label><button className="primary-button" type="submit">Submit ticket</button></section></form><div className="company-table-wrap"><h2>My tickets</h2>{tickets.map((item) => <p key={item._id}><strong>{item.subject}</strong> - {item.status}</p>)}</div><button className="primary-button" onClick={openWhatsApp}>WhatsApp Enquiry</button></>}
    </main>
  );
}

importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js");

// These values must match your Firebase project config.
// They are public and safe to include here.
firebase.initializeApp({
  apiKey: "AIzaSyDC6FTO4kBJjZFMYc9wEuv_odxInA7S0tg",
  authDomain: "declare-life.firebaseapp.com",
  projectId: "declare-life",
  storageBucket: "declare-life.firebasestorage.app",
  messagingSenderId: "1028864944099",
  appId: "1:1028864944099:web:89f4bec2bb026bdbbba2d6",
});

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {
  const { title, body } = payload.notification ?? {};
  if (!title) return;

  self.registration.showNotification(title, {
    body: body ?? "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: payload.data ?? {},
    actions: payload.data?.plan_id
      ? [{ action: "open", title: "Review Plan" }]
      : [],
  });
});

// When user clicks the notification, open/focus the app
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = "/";
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes(self.location.origin) && "focus" in client) {
            return client.focus();
          }
        }
        return clients.openWindow(url);
      })
  );
});

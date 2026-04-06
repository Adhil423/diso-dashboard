import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const SUPABASE_URL = 'https://kvjnyfyjgzhqkjcbunhy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2am55ZnlqZ3pocWtqY2J1bmh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTk2MzQsImV4cCI6MjA5MTA3NTYzNH0.1v8Y36-UrGdDmeUMPNEk8zbbGwJ0KkTZCEU0BjPnLrA';
const CLOUDINARY_CLOUD_NAME = 'dso3rqel9';
const CLOUDINARY_UPLOAD_PRESET = 'diso_uploads';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const teamName = localStorage.getItem('diso_team_name') || 'Unknown Unit';
const teamId = localStorage.getItem('diso_team_id');
document.getElementById('team-name').textContent = teamName;

if(!teamId) {
    window.location.href = 'index.html';
}

// ---------------------------
// MAP INITIALIZATION
// ---------------------------
let map = L.map('map').setView([8.5241, 76.9366], 13);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri',
    maxZoom: 20
}).addTo(map);

let myMarker = null;

// Update Live GPS
function sendLocationUpdate(lat, lng) {
    supabase.from('locations').upsert({ user_id: teamId, latitude: lat, longitude: lng }, { onConflict: 'user_id' }).then();
}

if (navigator.geolocation) {
    navigator.geolocation.watchPosition((pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        document.getElementById('gps-status').textContent = 'Tracking Active';
        
        if (!myMarker) {
            myMarker = L.circleMarker([lat, lng], { radius: 8, fillColor: '#3b82f6', color: '#fff', weight: 2 }).addTo(map);
            map.setView([lat, lng], 15);
        } else {
            myMarker.setLatLng([lat, lng]);
        }
        
        sendLocationUpdate(lat, lng);
    }, (err) => {
        document.getElementById('gps-status').textContent = 'Offline';
        document.getElementById('gps-status').style.color = '#ef4444';
    }, { enableHighAccuracy: true });
}

// ---------------------------
// CHAT INITIALIZATION
// ---------------------------
const messagesContainer = document.getElementById('messages-container');

const chatFile = document.getElementById('chat-file');
const filePreview = document.getElementById('file-preview-area');
const filePreviewName = document.getElementById('file-preview-name');
const sendBtn = document.getElementById('chat-send-btn');

if(chatFile) {
    chatFile.addEventListener('change', () => {
        if(chatFile.files[0]) {
            filePreviewName.textContent = chatFile.files[0].name;
            filePreview.style.display = 'block';
        } else {
            filePreview.style.display = 'none';
        }
    });
}

async function uploadToCloudinary(file) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`, { method: 'POST', body: formData });
    const data = await res.json();
    return data.secure_url;
  } catch (error) {
    console.error("Upload failed", error);
    return null;
  }
}

function renderMsg(sender, text, time, type = 'received', mediaUrl = null) {
    const container = document.getElementById('messages-container');
    const msgEl = document.createElement('div');
    msgEl.className = `message ${type}`;

    let mediaHtml = '';
    if (mediaUrl) {
        if (mediaUrl.match(/\.(jpeg|jpg|gif|png|webp)(\?.*)?$/i)) {
            mediaHtml = `<img src="${mediaUrl}" style="max-width:200px; border-radius:5px; margin-top:5px; display:block;" />`;
        } else if (mediaUrl.match(/\.(mp4|webm|ogg|mov)(\?.*)?$/i) || mediaUrl.includes('/video/upload/')) {
            mediaHtml = `<video src="${mediaUrl}" controls style="max-width:200px; border-radius:5px; margin-top:5px; display:block;"></video>`;
        } else {
            mediaHtml = `<a href="${mediaUrl}" target="_blank" style="color:var(--accent-blue); font-size:12px; display:block; margin-top:5px;">[Attached Media]</a>`;
        }
    }

    msgEl.innerHTML = `<strong>${sender}</strong><br/>${text}${mediaHtml}<span class="message-meta">${time}</span>`;
    container.appendChild(msgEl);
    container.scrollTop = container.scrollHeight;
}

// Fetch// Initial messages
supabase.from('messages').select('*').order('timestamp', { ascending: true }).limit(50).then(({ data }) => {
    if (data) {
        data.forEach(msg => {
            renderMsg(msg.sender_name, msg.message, new Date(msg.timestamp).toLocaleTimeString(), msg.sender_name === teamName ? 'sent' : 'received', msg.media_url);
        });
    }
});

// Subscribe to new messages
supabase.channel('public:messages')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
    if (payload.new.sender_name !== teamName) {
        renderMsg(payload.new.sender_name, payload.new.message, new Date(payload.new.timestamp).toLocaleTimeString(), 'received', payload.new.media_url);
    }
  }).subscribe();

// ---------------------------
// ALERT DISPATCH LOGIC
// ---------------------------
let alertMarkers = {};

function renderAssignedAlert(alert) {
    if (alert.status !== 'active') {
        const existingCard = document.getElementById(`alert-card-${alert.id}`);
        if(existingCard) existingCard.remove();
        
        if(alertMarkers[alert.id]) {
            alertMarkers[alert.id].setStyle({ fillColor: '#10b981', color: '#fff' });
            alertMarkers[alert.id].bindPopup(`<b>Resolved Incident</b><br/>${alert.message}`);
        } else if (alert.latitude && alert.longitude) {
            alertMarkers[alert.id] = L.circleMarker([alert.latitude, alert.longitude], { radius:12, fillColor:'#10b981', fillOpacity: 0.8, color:'#fff', weight:3 }).addTo(map);
            alertMarkers[alert.id].bindPopup(`<b>Resolved Incident</b><br/>${alert.message}`);
        }
        return;
    }

    if (!document.getElementById(`alert-card-${alert.id}`)) {
        const box = document.getElementById('assigned-alerts-box');
        const card = document.createElement('div');
        card.id = `alert-card-${alert.id}`;
        card.style.background = 'rgba(15, 23, 42, 0.9)';
        card.style.border = '1px solid #ef4444';
        card.style.padding = '12px';
        card.style.borderRadius = '8px';
        card.style.color = 'white';
        card.style.boxShadow = '0 10px 25px rgba(0,0,0,0.5)';
        card.innerHTML = `
            <div style="color:#ef4444; font-weight:bold; font-size:11px; margin-bottom:5px; text-transform:uppercase; letter-spacing:1px;">🚨 DISPATCHED ALERT</div>
            <div style="font-size:14px; margin-bottom:10px; line-height:1.4;">${alert.message}</div>
            ${alert.image_url ? `<img src="${alert.image_url}" style="width:100%; border-radius:4px; margin-bottom:10px;" />` : ''}
            <button class="resolve-btn" style="width:100%; padding:8px; background:#10b981; border:none; color:white; border-radius:4px; cursor:pointer; font-weight:bold;">Mark Resolved</button>
        `;
        
        card.querySelector('.resolve-btn').addEventListener('click', async () => {
             const btn = card.querySelector('.resolve-btn');
             btn.textContent = 'Resolving...';
             await supabase.from('alerts').update({ status: 'resolved' }).eq('id', alert.id);
             card.remove();
             if(alertMarkers[alert.id]) {
                 alertMarkers[alert.id].setStyle({ fillColor: '#10b981', color: '#fff' });
                 alertMarkers[alert.id].bindPopup('<b>Resolved Incident</b>').openPopup();
             }
        });
        box.prepend(card);
    }

    if (alert.latitude && alert.longitude && !alertMarkers[alert.id]) {
        alertMarkers[alert.id] = L.circleMarker([alert.latitude, alert.longitude], { radius:16, fillColor:'#ef4444', fillOpacity: 0.8, color:'#fff', weight:3 }).addTo(map);
        alertMarkers[alert.id].bindPopup('<b>Dispatched Incident</b>').openPopup();
        map.flyTo([alert.latitude, alert.longitude], 16, { animate: true, duration: 1.5 });
    }
}

// Fetch existing assigned (pulls historical green alerts and active red alerts)
supabase.from('alerts').select('*').eq('assigned_team_name', teamName).then(({data}) => {
    if(data) data.forEach(a => renderAssignedAlert(a));
});

// React to Admin dispatches live
supabase.channel('public:alerts:team')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, payload => {
    if (payload.new.assigned_team_name === teamName) {
        renderAssignedAlert(payload.new);
    }
  }).subscribe();

document.getElementById('chat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('chat-input');
    const txt = input.value.trim();
    const file = chatFile ? chatFile.files[0] : null;
    
    if (!txt && !file) return;

    if (sendBtn) {
        sendBtn.disabled = true;
    }

    let mUrl = null;
    if (file) {
        mUrl = await uploadToCloudinary(file);
    }
    
    input.value = '';
    if(chatFile) chatFile.value = '';
    if(filePreview) filePreview.style.display = 'none';

    // Optimistic UI updates
    renderMsg('You', txt, new Date().toLocaleTimeString(), 'sent', mUrl);

    // Waiting for completion
    const { error } = await supabase.from('messages').insert([{ sender_name: teamName, message: txt || 'Sent Media', media_url: mUrl }]);
    if (error) alert("Failed to send message: " + error.message);
    
    if (sendBtn) {
        sendBtn.disabled = false;
    }
});

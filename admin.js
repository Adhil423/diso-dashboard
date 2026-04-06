import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

// ============================================
// CONFIGURATION (REPLACE WITH YOUR KEYS)
// ============================================
const SUPABASE_URL = 'https://kvjnyfyjgzhqkjcbunhy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2am55ZnlqZ3pocWtqY2J1bmh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTk2MzQsImV4cCI6MjA5MTA3NTYzNH0.1v8Y36-UrGdDmeUMPNEk8zbbGwJ0KkTZCEU0BjPnLrA';
const CLOUDINARY_CLOUD_NAME = 'dso3rqel9';
const CLOUDINARY_UPLOAD_PRESET = 'diso_uploads';
const DEMO_MODE = false; // App is now expecting real Supabase credentials

// ============================================
// STATE
// ============================================
let map;
let markers = {};
let mockActiveInterval;
let supabase = null;
let availableTeams = [];

// Mock Data
const users = [
  { id: 'u1', name: 'Alpha Team', role: 'Responder', status: 'Active', avatar: 'AT', lat: 34.0522, lng: -118.2437 },
  { id: 'u2', name: 'Bravo Squad', role: 'Medic', status: 'Active', avatar: 'BS', lat: 34.055, lng: -118.25 },
  { id: 'u3', name: 'Charlie Unit', role: 'Support', status: 'Offline', avatar: 'CU', lat: 34.06, lng: -118.24 }
];

// ============================================
// INITIALIZATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  initUI();
  initMap();
  
  if (!DEMO_MODE && SUPABASE_URL !== 'YOUR_SUPABASE_URL') {
    initSupabase();
  } else {
    console.warn("DISO: Running in DEMO mode due to missing credentials.");
    initDemoMode();
  }
});

// Initialize Leaflet Map (OpenStreetMap)
window.initMap = function() {
  // Default to Thiruvananthapuram, Kerala
  map = L.map('map').setView([8.5241, 76.9366], 13);

  // Add Esri World Imagery TileLayer (Free Satellite View / Google Earth style)
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, etc.',
      maxZoom: 20
  }).addTo(map);

  if (DEMO_MODE) {
    users.forEach(u => updateMarker(u.id, u.lat, u.lng, u.status));
  }
};

// ============================================
// SUPABASE / REALTIME LOGIC
// ============================================
function initSupabase() {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  // 1. Fetch initial teams
  supabase.from('users').select('*').then(({ data }) => {
    if (data) {
      availableTeams = data.filter(u => u.role === 'team');
      document.getElementById('team-list-container').innerHTML = '';
      data.forEach(user => renderTeamMember(user));
      updateTeamCount(data);
    }
  });

  // 2. Fetch initial alerts
  supabase.from('alerts').select('*').order('timestamp', { ascending: false }).limit(20).then(({ data }) => {
    if (data) data.forEach(alert => renderAlert(alert));
  });

  // Subscriptions
  supabase.channel('public:locations')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'locations' }, payload => {
      const { user_id, latitude, longitude } = payload.new;
      updateMarker(user_id, latitude, longitude, 'Active');
    }).subscribe();

  supabase.channel('public:alerts')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alerts' }, payload => {
      renderAlert(payload.new);
    }).subscribe();
}

// ============================================
// CLOUDINARY UPLOAD LOGIC
// ============================================
async function uploadToCloudinary(file) {
  if (CLOUDINARY_CLOUD_NAME === 'YOUR_CLOUD_NAME') {
    console.warn("Cloudinary not configured. Returning dummy image.");
    return "https://images.unsplash.com/photo-1605810230434-7631ac76ec81?w=400&q=80";
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    return data.secure_url;
  } catch (error) {
    console.error("Upload failed", error);
    return null;
  }
}

// ============================================
// UI RENDERING
// ============================================
function initUI() {
  const dialog = document.getElementById('alert-dialog');
  const alertBtn = document.getElementById('new-alert-btn');
  const closeBtn = document.getElementById('close-dialog-btn');
  const alertForm = document.getElementById('create-alert-form');

  alertBtn.addEventListener('click', () => dialog.showModal());
  closeBtn.addEventListener('click', () => dialog.close());

  // Assign Team Logic
  const assignDialog = document.getElementById('assign-dialog');
  const assignBtn = document.getElementById('open-assign-btn');
  const closeAssignBtn = document.getElementById('close-assign-btn');
  const assignForm = document.getElementById('assign-team-form');

  if(assignBtn) assignBtn.addEventListener('click', () => assignDialog.showModal());
  if(closeAssignBtn) closeAssignBtn.addEventListener('click', () => assignDialog.close());

  if(assignForm) {
    assignForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('t-name').value;
      const user = document.getElementById('t-user').value;
      const pass = document.getElementById('t-pass').value;

      if (!DEMO_MODE && supabase) {
        const { error } = await supabase.from('users').insert([{
           username: user, password: pass, name: name, role: 'team', status: 'Offline'
        }]);
        if(error) alert('Error creating team: ' + error.message);
        else {
           alert('Team ' + name + ' created successfully!');
           assignDialog.close();
           assignForm.reset();
        }
      }
    });
  }

  // Handle New Alert
  alertForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = document.getElementById('alert-text-input').value;
    const status = document.getElementById('alert-status-input').value;
    const file = document.getElementById('alert-image-input').files[0];
    const submitBtn = document.getElementById('submit-alert-btn');
    
    submitBtn.textContent = 'Uploading...';
    submitBtn.disabled = true;

    let imageUrl = null;
    if (file) {
      imageUrl = await uploadToCloudinary(file);
    }

    const newAlert = {
      message: text,
      status: status,
      image_url: imageUrl,
      timestamp: new Date().toISOString()
    };

    if (!DEMO_MODE && supabase) {
      await supabase.from('alerts').insert([newAlert]);
    } else {
      renderAlert(newAlert, true);
    }

    submitBtn.textContent = 'Broadcast Alert';
    submitBtn.disabled = false;
    alertForm.reset();
    dialog.close();
  });

  // Map Search Logic
  const searchBtn = document.getElementById('map-search-btn');
  const searchInput = document.getElementById('map-search-input');
  
  if (searchBtn && searchInput) {
    searchBtn.addEventListener('click', async () => {
      const q = searchInput.value.trim();
      if (!q) return;

      // 1. Try Google Maps Coordinates format (Lat, Lng)
      const coordMatches = q.match(/^(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)$/);
      if (coordMatches) {
        const lat = parseFloat(coordMatches[1]);
        const lng = parseFloat(coordMatches[3]);
        if(map) map.flyTo([lat, lng], 16);
        return;
      }

      // 2. Try Geocoding (Place Name) via Nominatim API
      searchBtn.textContent = '...';
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (data && data.length > 0) {
           const lat = parseFloat(data[0].lat);
           const lon = parseFloat(data[0].lon);
           if(map) map.flyTo([lat, lon], 14);
        } else {
           alert("Location not found.");
        }
      } catch (err) { }
      searchBtn.textContent = 'Find';
    });
  }
}



function renderTeamMember(user) {
  const container = document.getElementById('team-list-container');
  const li = document.createElement('li');
  li.className = 'team-member';
  li.innerHTML = `
    <div class="member-info">
      <div class="member-avatar">${user.avatar || user.name.substring(0, 2)}</div>
      <div class="member-details">
        <h4>${user.name}</h4>
        <p>${user.role}</p>
      </div>
    </div>
    <div class="status-dot ${user.status === 'Active' ? 'active' : 'offline'}" title="${user.status}"></div>
  `;
  container.appendChild(li);
}

function renderAlert(alert, prepend = false) {
  const container = document.getElementById('alerts-container');
  const div = document.createElement('div');
  const critical = alert.status === 'active';
  
  div.className = `alert-card ${critical ? 'active' : ''}`;
  
  const timeStr = new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  
  let imgHtml = '';
  if (alert.image_url) {
    imgHtml = `<img src="${alert.image_url}" class="alert-image" alt="Alert Evidence" />`;
  }

  let dispatchHtml = '';
  if (critical && alert.id) {
    const options = availableTeams.map(t => `<option value="${t.name}" ${alert.assigned_team_name === t.name ? 'selected' : ''}>${t.name}</option>`).join('');
    dispatchHtml = `
      <div style="margin-top: 10px; display: flex; gap: 5px;">
        <select class="dispatch-select" style="flex:1; padding:4px; font-size:12px; background:rgba(0,0,0,0.5); color:white; border:1px solid #334155; outline:none; border-radius:3px;">
          <option value="">-- Unassigned --</option>
          ${options}
        </select>
        <button class="dispatch-btn" style="padding:4px 8px; font-size:12px; background:var(--accent-blue); color:white; border:none; cursor:pointer; border-radius:3px;">Assign</button>
      </div>
    `;
  } else if (alert.status === 'resolved') {
    dispatchHtml = `<div style="margin-top: 10px; font-size: 12px; color: var(--accent-green);">Resolved by ${alert.assigned_team_name || 'Unit'}</div>`;
  }

  div.innerHTML = `
    <div class="alert-header">
      <span>${critical ? '🔴 CRITICAL' : '🟢 UPDATE'}</span>
      <span>${timeStr}</span>
    </div>
    <div class="alert-message">${alert.message}</div>
    ${imgHtml}
    ${dispatchHtml}
  `;

  if (critical && alert.id) {
    const btn = div.querySelector('.dispatch-btn');
    if (btn) {
      btn.addEventListener('click', async () => {
        const select = div.querySelector('.dispatch-select');
        const teamName = select.value;
        const { error } = await supabase.from('alerts').update({ assigned_team_name: teamName || null }).eq('id', alert.id);
        if (error) window.alert(error.message);
        else {
          btn.textContent = 'Sent!';
          btn.style.background = 'var(--accent-green)';
          setTimeout(() => { btn.textContent = 'Assign'; btn.style.background = 'var(--accent-blue)'; }, 2000);
        }
      });
    }
  }

  if (prepend) {
    container.prepend(div);
  } else {
    container.appendChild(div);
  }
}

function updateMarker(id, lat, lng, status) {
  if (!map) return;

  if (markers[id]) {
    markers[id].setLatLng([lat, lng]);
  } else {
    const color = status === 'Active' ? '#10b981' : '#ef4444';
    // Create a custom circle marker
    markers[id] = L.circleMarker([lat, lng], {
      radius: 8,
      fillColor: color,
      fillOpacity: 1,
      color: '#ffffff',
      weight: 2,
      title: id
    }).addTo(map);
  }
}

function updateTeamCount(list) {
  const activeCount = list.filter(u => u.status === 'Active').length;
  document.getElementById('team-count').textContent = `${activeCount} Active`;
}

// ============================================
// DEMO MODE SETUP
// ============================================
function initDemoMode() {
  document.getElementById('team-list-container').innerHTML = '';
  users.forEach(u => renderTeamMember(u));
  updateTeamCount(users);

  renderAlert({ message: "Flood waters rising near sector 4.", status: "active", image_url: "https://images.unsplash.com/photo-1547683905-f686c993aae5?w=400&q=80", timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString() });
  renderAlert({ message: "Evacuation of shelter complete.", status: "resolved", image_url: null, timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString() });

  // Simulate movement
  mockActiveInterval = setInterval(() => {
    users.forEach(u => {
      if (u.status === 'Active') {
        u.lat += (Math.random() - 0.5) * 0.005;
        u.lng += (Math.random() - 0.5) * 0.005;
        updateMarker(u.id, u.lat, u.lng, u.status);
      }
    });
  }, 3000);
}

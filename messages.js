import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const SUPABASE_URL = 'https://kvjnyfyjgzhqkjcbunhy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2am55ZnlqZ3pocWtqY2J1bmh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTk2MzQsImV4cCI6MjA5MTA3NTYzNH0.1v8Y36-UrGdDmeUMPNEk8zbbGwJ0KkTZCEU0BjPnLrA';
const CLOUDINARY_CLOUD_NAME = 'dso3rqel9';
const CLOUDINARY_UPLOAD_PRESET = 'diso_uploads';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const messagesContainer = document.getElementById('messages-container');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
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

function renderMessage(sender, text, time, type = 'received', mediaUrl = null) {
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
  messagesContainer.appendChild(msgEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Initial Fetch
supabase.from('messages').select('*').order('timestamp', { ascending: true }).limit(100).then(({ data, error }) => {
  if (data) {
    data.forEach(msg => renderMessage(msg.sender_name, msg.message, new Date(msg.timestamp).toLocaleTimeString(), msg.sender_name === 'HQ Admin' ? 'sent' : 'received', msg.media_url));
  }
  if (error) {
    console.error("Fetch msg err:", error);
  }
});

// React to new messages from teams
supabase.channel('public:messages').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
  if (payload.new.sender_name !== 'HQ Admin') {
    renderMessage(payload.new.sender_name, payload.new.message, new Date(payload.new.timestamp).toLocaleTimeString(), 'received', payload.new.media_url);
  }
}).subscribe();

// Handle Sending
chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const txt = chatInput.value.trim();
  const file = chatFile ? chatFile.files[0] : null;
  if (!txt && !file) return;
  
  if (sendBtn) {
      sendBtn.textContent = 'Sending...';
      sendBtn.disabled = true;
  }
  
  let mUrl = null;
  if (file) {
      mUrl = await uploadToCloudinary(file);
  }

  chatInput.value = '';
  if(chatFile) chatFile.value = '';
  if(filePreview) filePreview.style.display = 'none';
  
  // Optimistic UI updates
  renderMessage('HQ Admin', txt, new Date().toLocaleTimeString(), 'sent', mUrl);
  
  // Real DB insert (waiting for completion to ensure no silent fail)
  const { error } = await supabase.from('messages').insert([{ sender_name: 'HQ Admin', message: txt || 'Sent Media', media_url: mUrl }]);
  if (error) {
      alert("Failed to send message: " + error.message);
  }
  
  if (sendBtn) {
      sendBtn.textContent = 'Send Directly';
      sendBtn.disabled = false;
  }
});

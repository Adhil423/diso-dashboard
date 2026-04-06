import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const SUPABASE_URL = 'https://kvjnyfyjgzhqkjcbunhy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2am55ZnlqZ3pocWtqY2J1bmh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTk2MzQsImV4cCI6MjA5MTA3NTYzNH0.1v8Y36-UrGdDmeUMPNEk8zbbGwJ0KkTZCEU0BjPnLrA';
const CLOUDINARY_CLOUD_NAME = 'dso3rqel9';
const CLOUDINARY_UPLOAD_PRESET = 'diso_uploads';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

let locationLat = null;
let locationLng = null;

document.getElementById('c-gps-btn').addEventListener('click', () => {
  const status = document.getElementById('gps-status');
  status.textContent = 'Locating...';
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(position => {
      locationLat = position.coords.latitude;
      locationLng = position.coords.longitude;
      status.textContent = 'GPS Attached \u2713';
      status.style.color = '#10b981';
    }, () => {
      status.textContent = 'Failed to get GPS';
      status.style.color = '#ef4444';
    });
  }
});

document.getElementById('citizen-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('c-submit');
  btn.textContent = 'Uploading...';
  btn.disabled = true;

  const name = document.getElementById('c-name').value;
  const phone = document.getElementById('c-phone').value;
  const desc = document.getElementById('c-desc').value;
  const file = document.getElementById('c-file').files[0];

  let imageUrl = null;
  if (file) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    try {
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/upload`, { method: 'POST', body: formData });
      const data = await res.json();
      imageUrl = data.secure_url;
    } catch (error) {
      console.error(error);
    }
  }

  const { error } = await supabase.from('alerts').insert([{
    citizen_name: name,
    citizen_phone: phone,
    message: desc,
    image_url: imageUrl,
    latitude: locationLat,
    longitude: locationLng,
    status: 'active'
  }]);

  if (error) {
    alert('Failed to send: ' + error.message);
    btn.textContent = 'Send Immediate Alert';
    btn.disabled = false;
  } else {
    alert('Alert submitted successfully! Help is on the way.');
    window.location.href = 'index.html';
  }
});

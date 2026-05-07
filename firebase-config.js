// ============================================
// FIREBASE CONFIG - Fill in your own values
// ============================================
// 1. Go to https://console.firebase.google.com
// 2. Create a new project (or use existing)
// 3. Click the gear icon > Project settings
// 4. Under "Your apps", copy the firebaseConfig object
// 5. Paste it below, replacing the placeholder values
// ============================================

const firebaseConfig = {
  apiKey: "AIzaSyB5KRxQVggssR4kbncNpVEpK2U8paXaxu8",
  authDomain: "project-1-8a8b4.firebaseapp.com",
  projectId: "project-1-8a8b4",
  storageBucket: "project-1-8a8b4.firebasestorage.app",
  messagingSenderId: "1009703865400",
  appId: "1:1009703865400:web:784b680a675524d191eacd"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Firestore reference
const db = firebase.firestore();

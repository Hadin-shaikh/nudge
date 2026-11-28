/**
 * Web-only Auth UX enhancements for nudge-f80fa.web.app.
 * - Uses Firebase signInWithPopup(auth, new GoogleAuthProvider()) for Continue with Google.
 * - Maps auth/invalid-credential and related Auth errors to clear actionable guidance.
 * Leaves extension/ and src/options/options.js completely untouched.
 */
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import { getFirebaseAuth } from "../ai/firebase.js";

function mapAuthError(err, fallback) {
  const code = err?.code || "";
  const msg = err?.message || "";
  if (
    code === "auth/invalid-credential" ||
    code === "auth/user-not-found" ||
    code === "auth/wrong-password" ||
    /auth\/invalid-credential/i.test(msg)
  ) {
    return "Invalid email or password. If you haven't created an account yet, click 'Sign up' first.";
  }
  if (code === "auth/email-already-in-use") {
    return "An account with this email already exists. Click 'Log in' instead.";
  }
  if (code === "auth/weak-password") {
    return "Password must be at least 6 characters.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Google sign-in popup was closed before finishing.";
  }
  return msg || fallback;
}

function initWebAuth() {
  const googleBtn = document.getElementById("google-signin-btn");
  const emailForm = document.getElementById("email-auth-form");
  const signupBtn = document.getElementById("email-signup-btn");
  const emailInput = document.getElementById("auth-email");
  const passwordInput = document.getElementById("auth-password");
  const authStatus = document.getElementById("auth-status");
  const authError = document.getElementById("auth-error");

  const showError = (msg) => {
    if (authError) {
      authError.textContent = msg;
      authError.hidden = false;
    }
    if (authStatus) authStatus.hidden = true;
  };

  const showStatus = (msg) => {
    if (authStatus) {
      authStatus.textContent = msg;
      authStatus.hidden = false;
    }
    if (authError) authError.hidden = true;
  };

  if (googleBtn) {
    googleBtn.addEventListener(
      "click",
      async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (authError) authError.hidden = true;
        try {
          const provider = new GoogleAuthProvider();
          await signInWithPopup(getFirebaseAuth(), provider);
          showStatus("Signed in with Google.");
        } catch (err) {
          showError(mapAuthError(err, "Google sign-in failed."));
        }
      },
      true
    );
  }

  if (emailForm && emailInput && passwordInput) {
    emailForm.addEventListener(
      "submit",
      async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (authError) authError.hidden = true;
        try {
          await signInWithEmailAndPassword(
            getFirebaseAuth(),
            emailInput.value.trim(),
            passwordInput.value
          );
          showStatus("Signed in.");
        } catch (err) {
          showError(mapAuthError(err, "Login failed."));
        }
      },
      true
    );
  }

  if (signupBtn && emailInput && passwordInput) {
    signupBtn.addEventListener(
      "click",
      async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (authError) authError.hidden = true;
        try {
          await createUserWithEmailAndPassword(
            getFirebaseAuth(),
            emailInput.value.trim(),
            passwordInput.value
          );
          showStatus("Account created and signed in.");
        } catch (err) {
          showError(mapAuthError(err, "Sign up failed."));
        }
      },
      true
    );
  }
}

initWebAuth();

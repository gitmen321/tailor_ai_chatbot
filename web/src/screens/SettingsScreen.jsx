import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import InstallSettingsCard from "../components/InstallSettingsCard.jsx";
import ScreenHeader from "../components/ScreenHeader.jsx";
import { setChatUiCleared } from "../api.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { useTheme } from "../contexts/ThemeContext.jsx";
import { useVoiceSettings } from "../contexts/VoiceSettingsContext.jsx";
import {
  WALLPAPERS,
  useWallpaper,
} from "../contexts/WallpaperContext.jsx";

const APP_VERSION = "0.2.0";

export default function SettingsScreen() {
  const { user } = useAuth();
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const { preference, setPreference } = useTheme();
  const {
    readAloud,
    setReadAloud,
    ttsSupported,
    isSpeaking,
    isLoadingSpeech,
    speakReply,
    speakText,
    stopSpeaking,
  } = useVoiceSettings();
  const {
    wallpaperId,
    customWallpaper,
    wallpaperClass,
    wallpaperStyle,
    setWallpaperId,
    setCustomWallpaperFromFile,
    clearCustomWallpaper,
  } = useWallpaper();
  const [wallpaperError, setWallpaperError] = useState(null);

  async function onPickWallpaper(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setWallpaperError(null);
    try {
      await setCustomWallpaperFromFile(file);
    } catch (err) {
      setWallpaperError(
        err?.message || "വാൾപേപ്പർ സേവ് ചെയ്യാൻ കഴിഞ്ഞില്ല."
      );
    }
  }

  return (
    <div className="app-shell sub-screen screen-slide-in">
      <ScreenHeader
        title="Settings"
        subtitle="ക്രമീകരണങ്ങൾ"
        backTo="/chat"
      />

      <div className="sub-scroll">
        <section className="settings-group">
          <h2 className="settings-group-title">
            <Icon name="download" size={13} />
            App
          </h2>
          <InstallSettingsCard />
        </section>

        <section className="settings-group">
          <h2 className="settings-group-title">
            <Icon name="sun" size={13} />
            Appearance
          </h2>
          <div className="settings-card">
            <p className="settings-row-label">Theme</p>
            <div className="segmented" role="group" aria-label="Theme">
              {[
                { id: "light", label: "Light", icon: "sun" },
                { id: "dark", label: "Dark", icon: "moon" },
                { id: "system", label: "System", icon: "monitor" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`segmented-btn ${
                    preference === opt.id ? "is-active" : ""
                  }`}
                  onClick={() => setPreference(opt.id)}
                >
                  <Icon name={opt.icon} size={15} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2 className="settings-group-title">
            <Icon name="palette" size={13} />
            Chat wallpaper
          </h2>
          <div className="settings-card">
            <div
              className={`wallpaper-live ${wallpaperClass}`}
              style={wallpaperStyle}
            >
              <div className="wallpaper-live-bubble">നമസ്കാരം</div>
            </div>
            <div className="wallpaper-grid">
              {WALLPAPERS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={`wallpaper-swatch wallpaper-${w.id} ${
                    wallpaperId === w.id ? "is-active" : ""
                  }`}
                  style={w.image ? { backgroundImage: `url(${w.image})` } : undefined}
                  onClick={() => setWallpaperId(w.id)}
                  aria-label={w.label}
                >
                  <span>{w.labelMl}</span>
                </button>
              ))}
              {customWallpaper ? (
                <button
                  type="button"
                  className={`wallpaper-swatch wallpaper-swatch-custom ${
                    wallpaperId === "custom" ? "is-active" : ""
                  }`}
                  style={{ backgroundImage: `url(${customWallpaper})` }}
                  onClick={() => setWallpaperId("custom")}
                  aria-label="Custom wallpaper"
                >
                  <span>സ്വന്തം</span>
                </button>
              ) : null}
            </div>
            <div className="wallpaper-upload-row">
              <label className="wallpaper-upload-btn">
                <input
                  type="file"
                  accept="image/*"
                  onChange={onPickWallpaper}
                />
                <Icon name="camera" size={16} />
                സ്വന്തം ഫോട്ടോ
              </label>
              {customWallpaper ? (
                <button
                  type="button"
                  className="wallpaper-clear-btn"
                  onClick={clearCustomWallpaper}
                >
                  Remove photo
                </button>
              ) : null}
            </div>
            {wallpaperError ? (
              <p className="settings-error" role="alert">
                {wallpaperError}
              </p>
            ) : null}
          </div>
        </section>

        <section className="settings-group">
          <h2 className="settings-group-title">
            <Icon name="waveform" size={13} />
            Voice
          </h2>
          <div className="settings-card">
            <div className="settings-toggle-row">
              <div>
                <p className="settings-row-label settings-row-label-inline">
                  Read replies aloud
                </p>
                <p className="settings-hint">മറുപടി ഉറക്കെ വായിക്കുക</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={readAloud}
                aria-label="Read replies aloud"
                className={`toggle-switch ${readAloud ? "is-on" : ""}`}
                disabled={!ttsSupported}
                onClick={() => setReadAloud(!readAloud)}
              >
                <span className="toggle-knob" />
              </button>
            </div>
            {ttsSupported ? (
              <p className="settings-note settings-note-ok" role="status">
                <Icon name="check" size={14} />
                <span>
                  മലയാളം വായന സെർവർ വഴി — PC, ഫോൺ എല്ലായിടത്തും പ്രവർത്തിക്കും.
                </span>
              </p>
            ) : null}
          </div>
        </section>

        <section className="settings-group">
          <h2 className="settings-group-title">
            <Icon name="user" size={13} />
            Account
          </h2>
          <div className="settings-card settings-list">
            <Link to="/profile" className="settings-link-row">
              <span className="settings-link-icon">
                <Icon name="user" size={17} />
              </span>
              <span>Profile</span>
              <Icon name="chevron-right" size={17} className="chevron" />
            </Link>
          </div>
        </section>

        <section className="settings-group">
          <h2 className="settings-group-title"><Icon name="trash" size={13} /> Chat display</h2>
          <div className="settings-card">
            <p className="settings-hint">Hide the chat from this device. Saved history remains available and can be restored in chat.</p>
            <button type="button" className="records-danger" onClick={() => setShowClearConfirm(true)}>Clear chat from this screen</button>
          </div>
        </section>

        <section className="settings-group">
          <h2 className="settings-group-title">
            <Icon name="sparkle" size={13} />
            About
          </h2>
          <div className="settings-card about-card">
            <span className="about-mark" aria-hidden="true">
              <Icon name="needle" size={24} />
            </span>
            <p className="about-version">Version {APP_VERSION}</p>
            <p className="muted about-credit">Created by Raaz</p>
          </div>
        </section>
      </div>
      {showClearConfirm && <div className="records-dialog-backdrop" role="presentation" onClick={() => setShowClearConfirm(false)}>
        <div className="records-dialog" role="alertdialog" aria-modal="true" aria-labelledby="clear-chat-title" aria-describedby="clear-chat-description" onClick={(event) => event.stopPropagation()}>
          <h2 id="clear-chat-title">Clear chat from this screen?</h2>
          <p id="clear-chat-description">Messages will be hidden on this device. Your saved chat history is not deleted, and you can restore it from chat.</p>
          <div className="records-dialog-actions"><button type="button" onClick={() => setShowClearConfirm(false)}>Cancel</button><button type="button" className="records-danger" onClick={() => { setChatUiCleared(user.id, true); setShowClearConfirm(false); }}>Clear screen</button></div>
        </div>
      </div>}
    </div>
  );
}

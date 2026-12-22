(function (global) {
  const PLATFORM = global.PRISM_PLATFORM || "standalone";
  const ADSGRAM_CFG = global.PRISM_ADSGRAM || { rewardedBlockId: "", interstitialBlockId: "" };
  const INTERSTITIAL_COOLDOWN_MS = 65000;

  let ysdk = null;
  let yaStorage = null;
  let cgReady = false;
  let tg = null;
  let adsgramRewarded = null;
  let adsgramInterstitial = null;
  let lastInterstitialAt = Date.now() - 45000; // Wait at least ~20s before very first midgame ad
  let gameplayActive = false;
  let readyCalled = false;
  let adOpenCount = 0;

  function safeLocalGet(key) {
    try { return global.localStorage.getItem(key); } catch (_) { return null; }
  }
  function safeLocalSet(key, val) {
    try { global.localStorage.setItem(key, val); } catch (_) {}
  }

  function onAdStart() {
    adOpenCount++;
    global.PrismAudio && global.PrismAudio.setTempMuted(true);
    if (gameplayActive) stopGameplayInternal();
  }

  function onAdEnd() {
    adOpenCount = Math.max(0, adOpenCount - 1);
    if (adOpenCount === 0 && !document.hidden) {
      global.PrismAudio && global.PrismAudio.setTempMuted(false);
    }
    if (gameplayActive && adOpenCount === 0) startGameplayInternal();
  }

  function startGameplayInternal() {
    try {
      if (PLATFORM === "yandex" && ysdk && ysdk.features && ysdk.features.GameplayAPI) {
        ysdk.features.GameplayAPI.start();
      } else if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
        global.CrazyGames.SDK.game.gameplayStart();
      }
    } catch (_) {}
  }

  function stopGameplayInternal() {
    try {
      if (PLATFORM === "yandex" && ysdk && ysdk.features && ysdk.features.GameplayAPI) {
        ysdk.features.GameplayAPI.stop();
      } else if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
        global.CrazyGames.SDK.game.gameplayStop();
      }
    } catch (_) {}
  }

  const SDK = {
    platform: PLATFORM,
    async init() {
      let langHint = null;
      try {
        if (PLATFORM === "yandex" && global.YaGames) {
          ysdk = await global.YaGames.init();
          try {
            yaStorage = await ysdk.getStorage();
          } catch (_) {}
          if (ysdk && ysdk.environment && ysdk.environment.i18n) {
            langHint = ysdk.environment.i18n.lang;
          }
        } else if (PLATFORM === "crazygames" && global.CrazyGames && global.CrazyGames.SDK) {
          await global.CrazyGames.SDK.init();
          cgReady = true;
          try { global.CrazyGames.SDK.game.loadingStart(); } catch (_) {}
          langHint = "en";
        } else if (PLATFORM === "telegram" && global.Telegram && global.Telegram.WebApp) {
          tg = global.Telegram.WebApp;
          try {
            tg.ready();
            tg.expand();
            if (typeof tg.disableVerticalSwipes === "function") tg.disableVerticalSwipes();
            if (typeof tg.setHeaderColor === "function") tg.setHeaderColor("#0b0f1e");
            if (typeof tg.setBackgroundColor === "function") tg.setBackgroundColor("#0b0f1e");
            const userLang = tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code;
            if (userLang) langHint = userLang;
          } catch (_) {}
          if (global.Adsgram) {
            try {
              if (ADSGRAM_CFG.rewardedBlockId) {
                adsgramRewarded = global.Adsgram.init({ blockId: String(ADSGRAM_CFG.rewardedBlockId) });
              }
              if (ADSGRAM_CFG.interstitialBlockId) {
                const intId = String(ADSGRAM_CFG.interstitialBlockId);
                adsgramInterstitial = global.Adsgram.init({
                  blockId: intId.startsWith("int-") ? intId : "int-" + intId
                });
              }
            } catch (_) {}
          }
        }
      } catch (err) {
        console.warn("[PrismSDK] init fallback:", err);
      }
      return { langHint };
    },

    loadingReady() {
      if (readyCalled) return;
      readyCalled = true;
      try {
        if (PLATFORM === "yandex" && ysdk && ysdk.features && ysdk.features.LoadingAPI) {
          ysdk.features.LoadingAPI.ready();
        } else if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
          global.CrazyGames.SDK.game.loadingStop();
        }
      } catch (_) {}
    },

    gameplayStart() {
      if (gameplayActive) return;
      gameplayActive = true;
      if (adOpenCount === 0) startGameplayInternal();
    },

    gameplayStop() {
      if (!gameplayActive) return;
      gameplayActive = false;
      stopGameplayInternal();
    },

    loadData(key) {
      try {
        if (PLATFORM === "yandex" && yaStorage && typeof yaStorage.getItem === "function") {
          const val = yaStorage.getItem(key);
          if (val !== null && val !== undefined) return val;
        }
        if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
          const val = global.CrazyGames.SDK.data.getItem(key);
          if (val !== null && val !== undefined) return val;
        }
      } catch (_) {}
      return safeLocalGet(key);
    },

    saveData(key, value) {
      safeLocalSet(key, value);
      try {
        if (PLATFORM === "yandex" && yaStorage && typeof yaStorage.setItem === "function") {
          yaStorage.setItem(key, value);
        }
        if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
          global.CrazyGames.SDK.data.setItem(key, value);
        }
        if (PLATFORM === "telegram" && tg && tg.CloudStorage && value.length < 4000) {
          tg.CloudStorage.setItem(key, value, () => {});
        }
      } catch (_) {}
    },

    submitScore(score) {
      if (PLATFORM === "yandex" && ysdk && typeof ysdk.getLeaderboards === "function") {
        ysdk.getLeaderboards()
          .then((lb) => lb.setLeaderboardScore("best_score", Math.floor(score)))
          .catch(() => {});
      }
    },

    haptic(kind) {
      try {
        if (tg && tg.HapticFeedback) {
          if (kind === "light") tg.HapticFeedback.impactOccurred("light");
          else if (kind === "medium") tg.HapticFeedback.impactOccurred("medium");
          else if (kind === "heavy") tg.HapticFeedback.impactOccurred("heavy");
          else if (kind === "success") tg.HapticFeedback.notificationOccurred("success");
          else if (kind === "error") tg.HapticFeedback.notificationOccurred("error");
          return;
        }
        if (global.navigator && typeof global.navigator.vibrate === "function") {
          if (kind === "heavy") global.navigator.vibrate(24);
          else if (kind === "medium") global.navigator.vibrate(14);
          else global.navigator.vibrate(8);
        }
      } catch (_) {}
    },

    showInterstitial() {
      const now = Date.now();
      if (now - lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) {
        return Promise.resolve(false);
      }
      if (PLATFORM === "yandex" && ysdk && ysdk.adv) {
        return new Promise((resolve) => {
          onAdStart();
          let settled = false;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            if (ok) lastInterstitialAt = Date.now();
            onAdEnd();
            resolve(ok);
          };
          try {
            ysdk.adv.showFullscreenAdv({
              callbacks: {
                onClose: (wasShown) => finish(!!wasShown),
                onError: () => finish(false)
              }
            });
          } catch (_) {
            finish(false);
          }
        });
      }
      if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
        return new Promise((resolve) => {
          onAdStart();
          let settled = false;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            if (ok) lastInterstitialAt = Date.now();
            onAdEnd();
            resolve(ok);
          };
          try {
            global.CrazyGames.SDK.ad.requestAd("midgame", {
              adStarted: () => {},
              adFinished: () => finish(true),
              adError: () => finish(false)
            });
          } catch (_) {
            finish(false);
          }
        });
      }
      if (PLATFORM === "telegram" && adsgramInterstitial) {
        onAdStart();
        return adsgramInterstitial.show()
          .then(() => { lastInterstitialAt = Date.now(); onAdEnd(); return true; })
          .catch(() => { onAdEnd(); return false; });
      }
      return Promise.resolve(false);
    },

    showRewarded() {
      if (PLATFORM === "yandex" && ysdk && ysdk.adv) {
        return new Promise((resolve) => {
          onAdStart();
          let rewarded = false;
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            onAdEnd();
            resolve(rewarded);
          };
          try {
            ysdk.adv.showRewardedVideo({
              callbacks: {
                onRewarded: () => { rewarded = true; },
                onClose: () => finish(),
                onError: () => finish()
              }
            });
          } catch (_) {
            finish();
          }
        });
      }
      if (PLATFORM === "crazygames" && cgReady && global.CrazyGames && global.CrazyGames.SDK) {
        return new Promise((resolve) => {
          onAdStart();
          let settled = false;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            onAdEnd();
            resolve(ok);
          };
          try {
            global.CrazyGames.SDK.ad.requestAd("rewarded", {
              adStarted: () => {},
              adFinished: () => finish(true),
              adError: () => finish(false)
            });
          } catch (_) {
            finish(false);
          }
        });
      }
      if (PLATFORM === "telegram" && adsgramRewarded) {
        onAdStart();
        return adsgramRewarded.show()
          .then(() => { onAdEnd(); return true; })
          .catch(() => { onAdEnd(); return false; });
      }
      return Promise.resolve(false);
    },

    canShowRewarded() {
      return (
        (PLATFORM === "yandex" && !!(ysdk && ysdk.adv)) ||
        (PLATFORM === "crazygames" && cgReady) ||
        (PLATFORM === "telegram" && !!adsgramRewarded)
      );
    }
  };

  global.PrismSDK = SDK;
})(window);

(function (global) {
  const STRINGS = {
    ru: {
      title: "ПРИЗМА БЛОК",
      subtitle: "Собирай линии, лови комбо, открывай темы",
      score: "СЧЁТ",
      best: "РЕКОРД",
      coins: "МОНЕТЫ",
      streak: "СЕРИЯ",
      stars: "ЗВЁЗДЫ",
      earned: "НАГРАДА",
      classic: "КЛАССИКА",
      levels: "УРОВНИ",
      daily: "ДЕНЬ",
      playClassic: "ИГРАТЬ · КЛАССИКА",
      themes: "ТЕМЫ",
      themesTitle: "ТЕМЫ ПОЛЯ",
      levelsTitle: "УРОВНИ",
      soundOn: "ЗВУК: ВКЛ",
      soundOff: "ЗВУК: ВЫКЛ",
      bomb: "БОМБА",
      rotate: "ПОВОРОТ",
      reroll: "ОБНОВИТЬ",
      bombHint: "Нажми на поле, чтобы взорвать 3×3",
      bombCancel: "Бомба отменена",
      rotateNone: "Эти фигуры нельзя повернуть",
      rotated: "Фигуры повёрнуты!",
      rerolled: "Новый набор фигур!",
      noCoins: "Недостаточно монет",
      adUnavailable: "Реклама недоступна сейчас",
      adRewarded: "Награда получена!",
      refillTitle: "ПОПОЛНИТЬ БУСТЕР",
      refillBombDesc: "Взрывает квадрат 3×3 и освобождает место на поле.",
      refillRotateDesc: "Поворачивает все фигуры в лотке на 90°.",
      refillRerollDesc: "Заменяет фигуры на новый гарантированный набор.",
      watchAdFree: "+1 ЗА РЕКЛАМУ",
      buyFor: "КУПИТЬ · {price}",
      cancel: "ОТМЕНА",
      gameOver: "НЕТ ХОДОВ",
      levelComplete: "УРОВЕНЬ ПРОЙДЕН!",
      dailyComplete: "ЗАДАЧА ДНЯ РЕШЕНА!",
      dailyDone: "ГОТОВО",
      dailyNew: "НОВАЯ",
      revive: "ВТОРОЙ ШАНС",
      revivedToast: "Центр очищен — вперёд!",
      doubleCoins: "×2 МОНЕТЫ",
      playAgain: "ИГРАТЬ СНОВА",
      nextLevel: "ДАЛЕЕ",
      menu: "МЕНЮ",
      levelLabel: "УРОВЕНЬ {n}",
      dailyLabel: "ЗАДАЧА ДНЯ",
      goalScore: "Очки: {cur}/{target}",
      goalLines: "Линии: {cur}/{target}",
      goalGems: "Кристаллы: {cur}/{target}",
      allClear: "ЧИСТОЕ ПОЛЕ!",
      combo: "КОМБО ×{n}",
      multiLine: ["", "", "ДВОЙНАЯ!", "ТРОЙНАЯ!", "МЕГА ×4!", "ЛЕГЕНДА!"],
      themeEquipped: "ВЫБРАНО",
      themeOwned: "ВЫБРАТЬ",
      themeObsidian: "Обсидиан Неон",
      themeSunset: "Закатное Стекло",
      themeJade: "Нефритовый Храм",
      themeArctic: "Арктика",
      free: "БЕСПЛАТНО",
      coinDoubled: "Монеты удвоены!"
    },
    en: {
      title: "PRISM STACK",
      subtitle: "Clear lines, chain combos, unlock themes",
      score: "SCORE",
      best: "BEST",
      coins: "COINS",
      streak: "STREAK",
      stars: "STARS",
      earned: "REWARD",
      classic: "CLASSIC",
      levels: "LEVELS",
      daily: "DAILY",
      playClassic: "PLAY · CLASSIC",
      themes: "THEMES",
      themesTitle: "BOARD THEMES",
      levelsTitle: "LEVELS",
      soundOn: "SOUND: ON",
      soundOff: "SOUND: OFF",
      bomb: "BOMB",
      rotate: "ROTATE",
      reroll: "REROLL",
      bombHint: "Tap any board cell to blast 3×3",
      bombCancel: "Bomb cancelled",
      rotateNone: "These shapes look the same rotated",
      rotated: "Tray rotated!",
      rerolled: "Fresh pieces dealt!",
      noCoins: "Not enough coins",
      adUnavailable: "Ad unavailable right now",
      adRewarded: "Reward claimed!",
      refillTitle: "REFILL BOOSTER",
      refillBombDesc: "Blasts a 3×3 area and clears room on the board.",
      refillRotateDesc: "Rotates every piece in your tray by 90°.",
      refillRerollDesc: "Deals a fresh set with a guaranteed valid move.",
      watchAdFree: "+1 WITH AD",
      buyFor: "BUY · {price}",
      cancel: "CANCEL",
      gameOver: "NO MOVES LEFT",
      levelComplete: "LEVEL CLEARED!",
      dailyComplete: "DAILY COMPLETE!",
      dailyDone: "DONE",
      dailyNew: "NEW",
      revive: "SECOND CHANCE",
      revivedToast: "Center cleared — keep going!",
      doubleCoins: "×2 COINS",
      playAgain: "PLAY AGAIN",
      nextLevel: "NEXT LEVEL",
      menu: "MENU",
      levelLabel: "LEVEL {n}",
      dailyLabel: "DAILY PUZZLE",
      goalScore: "Score: {cur}/{target}",
      goalLines: "Lines: {cur}/{target}",
      goalGems: "Gems: {cur}/{target}",
      allClear: "ALL CLEAR!",
      combo: "COMBO ×{n}",
      multiLine: ["", "", "DOUBLE!", "TRIPLE!", "MEGA ×4!", "LEGEND!"],
      themeEquipped: "EQUIPPED",
      themeOwned: "EQUIP",
      themeObsidian: "Obsidian Neon",
      themeSunset: "Sunset Glass",
      themeJade: "Jade Temple",
      themeArctic: "Arctic Frost",
      free: "FREE",
      coinDoubled: "Coins doubled!"
    }
  };

  let currentLang = "ru";

  function detectLang(hint) {
    try {
      const urlLang = new URLSearchParams(global.location.search).get("lang");
      if (urlLang && STRINGS[urlLang.toLowerCase().slice(0, 2)]) {
        return urlLang.toLowerCase().slice(0, 2);
      }
    } catch (_) {}
    if (hint && typeof hint === "string") {
      const code = hint.toLowerCase().slice(0, 2);
      return code === "ru" || code === "be" || code === "kk" || code === "uk" ? "ru" : "en";
    }
    const def = global.PRISM_DEFAULT_LANG;
    if (def && STRINGS[def]) return def;
    const nav = (global.navigator && global.navigator.language) || "en";
    return nav.toLowerCase().startsWith("ru") || nav.toLowerCase().startsWith("be") || nav.toLowerCase().startsWith("uk") || nav.toLowerCase().startsWith("kk") ? "ru" : "en";
  }

  function setLang(lang) {
    currentLang = STRINGS[lang] ? lang : "en";
    document.documentElement.lang = currentLang;
    document.title = t("title");
    applyDOM();
    return currentLang;
  }

  function getLang() {
    return currentLang;
  }

  function t(key, vars) {
    const dict = STRINGS[currentLang] || STRINGS.en;
    let val = dict[key] !== undefined ? dict[key] : STRINGS.en[key];
    if (Array.isArray(val)) return val;
    if (typeof val !== "string") return key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        val = val.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
      });
    }
    return val;
  }

  function applyDOM() {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const val = t(key);
      if (typeof val === "string") el.textContent = val;
    });
    const badge = document.getElementById("langBadge");
    if (badge) badge.textContent = currentLang.toUpperCase();
  }

  global.PrismI18N = { detectLang, setLang, getLang, t, applyDOM };
})(window);

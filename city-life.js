"use strict";

window.cityLife = (() => {
  const minute = 60_000;
  const budgets = { Light: 12, Standard: 24, Hard: 42 };
  const upgrades = [
    { id: "fountain", name: "Moonwell Fountain", price: 6, detail: "A blue fountain splashes in the lower plaza." },
    { id: "market", name: "Night Market", price: 15, detail: "A row of striped stalls opens beside the tramline." },
    { id: "balcony", name: "King Fate’s Balcony", price: 26, detail: "A royal balcony and banner crown the hilltop tower." }
  ];

  function entitlement(task) {
    return Math.ceil((budgets[task.difficulty] ?? 24) * task.progress / task.total) +
      (task.progress === task.total ? 8 : 0);
  }

  function create(tasks, now) {
    const earned = Object.fromEntries(tasks.filter((task) => task.progress > 0).map((task) =>
      [task.id, { progress: task.progress, coins: entitlement(task) }]));
    return {
      coins: Object.values(earned).reduce((total, item) => total + item.coins, 0),
      lastProgress: now, earned, owned: []
    };
  }

  function restore(city, tasks, now) {
    if (!city || !Number.isSafeInteger(city.coins) || city.coins < 0 || !Number.isFinite(city.lastProgress) ||
        !city.earned || typeof city.earned !== "object" || Array.isArray(city.earned) || !Array.isArray(city.owned) ||
        !Object.values(city.earned).every((claim) => Number.isSafeInteger(claim?.coins) && claim.coins >= 0 &&
          Number.isSafeInteger(claim.progress) && claim.progress >= 0)) return create(tasks, now);
    return city;
  }

  function advance(city, previous, task, now) {
    const claim = Object.hasOwn(city.earned, task.id) ? city.earned[task.id] : { progress: 0, coins: 0 };
    if (task.progress <= Math.max(previous.progress, claim.progress)) return { city, coins: 0 };
    const coins = Math.max(0, entitlement(task) - claim.coins);
    return {
      city: { ...city, lastProgress: now, coins: city.coins + coins,
        earned: { ...city.earned, [task.id]: { progress: task.progress, coins: claim.coins + coins } } },
      coins
    };
  }

  function mood(city, now) {
    const idle = Math.max(0, now - city.lastProgress);
    if (idle < 60 * minute) return { key: "awake", label: "Lively", strength: 1,
      text: "The city is awake. It begins to quiet in " + Math.ceil((60 * minute - idle) / minute) + " min." };
    const decay = Math.min(1, (idle - 60 * minute) / (180 * minute));
    return decay < 1 ?
      { key: "quiet", label: "Quieting", strength: 0.76 - decay * 0.56, text: "Windows are going dark. Log fresh study progress to bring the city back." } :
      { key: "dormant", label: "Dormant", strength: 0.19, text: "The city is resting. Your next genuine study checkpoint will wake it." };
  }

  function buy(city, id) {
    const upgrade = upgrades.find((item) => item.id === id);
    if (!upgrade || city.owned.includes(id) || city.coins < upgrade.price) return null;
    return { ...city, coins: city.coins - upgrade.price, owned: [...city.owned, id] };
  }

  return { upgrades, create, restore, advance, mood, buy };
})();

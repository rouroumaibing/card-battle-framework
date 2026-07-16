// framework/ui/shell/app.js — game-agnostic router。tabs 与 screens 均从 theme 派生。
// 存储层（ns = theme.meta.id）与卡组规则（theme.deck.rules）在此构造并注入各真实屏。
import { TabBar } from './tabBar.js';
import { HomeScreen } from './screens/homeScreen.js';
import { PlaceholderScreen } from './screens/placeholderScreen.js';
import { GalleryScreen } from './screens/galleryScreen.mjs';
import { DeckScreen } from './screens/deckScreen.mjs';
import { SettingsScreen } from './screens/settingsScreen.mjs';
import { ProfileScreen } from './screens/profileScreen.mjs';
import { MatchScreen } from './screens/matchScreen.mjs';
import { BattleScreen } from './screens/battleScreen.mjs';
import { OnlineLobbyScreen } from './screens/onlineLobbyScreen.mjs';
import { EngineBridge } from './engineBridge.mjs';
import { NetManager } from '../../network/netManager.mjs';
import { NetworkBridge } from '../../network/networkBridge.mjs';
import { processCommand, getLegalCommands, checkWinner } from '../../engine/dist/gameEngine.mjs';
import { EffectRegistry } from '../../engine/dist/effects.mjs';
import { createDefaultFxPresenter } from './fx/defaultFxPresenter.mjs';
import { createDeckStore } from './stores/deckStore.mjs';
import { createSettingsStore } from './stores/settingsStore.mjs';
import { createProfileStore } from './stores/profileStore.mjs';
import { createRecordStore } from './stores/recordStore.mjs';
import { createDeckRules } from './deckRules.mjs';

// battle 路由无对应页签（tabbar 隐藏）；onlineLobby 为后续联网切片预留、本切片不可达。
const HIDE_TABBAR_ROUTES = new Set(['battle']);
const FLOATING_TABBAR_ROUTES = new Set(['home', 'onlineLobby']);

export class App {
  constructor(theme, cards, presets, runtime = {}) {
    this.theme = theme;
    this.cards = cards || [];
    this.presets = presets || [];
    this.runtime = runtime || {};
    this.container = document.getElementById('app');
    this.container.innerHTML = '<div id="tabbar-host"></div><div id="screen-host"></div>';
    this.tabBar = new TabBar(this, theme.tabs || [], (theme.home && theme.home.logo) || (theme.meta && theme.meta.title) || '');
    this.tabBar.mount(document.getElementById('tabbar-host'));
    this.screenHost = document.getElementById('screen-host');
    this.net = null;
    this.screens = this._buildScreens(theme);
    this.current = null;
  }

  _buildScreens(theme) {
    const ns = theme.meta.id;
    const deckStore = createDeckStore(ns);
    const settingsStore = createSettingsStore(ns);
    const profileStore = createProfileStore(ns);
    const recordStore = createRecordStore(ns);
    const deckRules = createDeckRules(theme.deck.rules);
    const difficultyLabels =
      (theme.settings && theme.settings.labels && theme.settings.labels.difficulty) || {};

    // presenter 工厂（游戏不注入即用默认）；屏内以 services 实例化，见 BattleScreen。
    const runtime = this.runtime || {};
    this.createBattleFx = runtime.createBattleFx || createDefaultFxPresenter;
    // 引擎门面：需注入 rules/registerEffects + 带 getCardById 的引擎卡牌模块（runtime.cards，
    // 区别于 this.cards 的纯数据数组）；缺失（无对战 runtime）则不落地 battle 屏。
    let engineBridge = null;
    if (runtime.rules && runtime.registerEffects && runtime.cards) {
      engineBridge = new EngineBridge(
        { meta: runtime.meta, cards: runtime.cards, rules: runtime.rules, registerEffects: runtime.registerEffects },
        settingsStore
      );
    }

    const screens = { home: new HomeScreen(this, theme.home, theme.meta) };
    for (const tab of theme.tabs || []) {
      if (tab.id === 'home') continue;
      if (tab.id === 'gallery') {
        screens[tab.id] = new GalleryScreen(this, this.cards, theme);
      } else if (tab.id === 'deck') {
        screens[tab.id] = new DeckScreen(this, this.cards, this.presets, deckStore, deckRules, theme);
      } else if (tab.id === 'settings') {
        screens[tab.id] = new SettingsScreen(this, settingsStore, theme.settings);
      } else if (tab.id === 'profile') {
        screens[tab.id] = new ProfileScreen(this, profileStore, recordStore, theme.profile, difficultyLabels);
      } else if (tab.id === 'match') {
        screens[tab.id] = new MatchScreen(this, this.cards, this.presets, deckStore, theme);
      } else {
        screens[tab.id] = new PlaceholderScreen(this, tab.label);
      }
    }
    // battle 无对应页签，显式登记（需 runtime 引擎门面）。
    if (engineBridge) {
      screens.battle = new BattleScreen(
        this, engineBridge, this.cards, theme, this.createBattleFx, recordStore, settingsStore
      );
    }

    // 联网大厅 + NetManager 单例：仅当 theme.online.serverUrl 配置且具备对战 runtime。
    // NetworkBridge 需要 statePack（rules/effects/getCardById）以在 JSON 序列化后的 state 上跑乐观预演。
    const onlineCfg = theme.online || {};
    if (onlineCfg.serverUrl && runtime.rules && runtime.registerEffects && runtime.cards) {
      const onlineRegistry = new EffectRegistry();
      runtime.registerEffects(onlineRegistry);
      const onlineStatePack = {
        rules: runtime.rules,
        effects: onlineRegistry,
        getCardById: runtime.cards.getCardById,
      };
      const cardIndex = new Map((this.cards || []).map((c) => [c.id, c]));
      this.net = new NetManager({ serverUrl: onlineCfg.serverUrl, ns });
      this.net.onGameStart = (msg) => {
        const netBridge = new NetworkBridge(msg.state, msg.player, this.net, {
          chatStore: this.net.chatStore,
          cardIndex,
          statePack: onlineStatePack,
        });
        netBridge.setEngineFns({ processCommand, getLegalCommands, checkWinner });
        this.navigate('battle', {
          mode: 'online',
          netBridge,
          net: this.net,
          chatStore: this.net.chatStore,
        });
      };
      screens.onlineLobby = new OnlineLobbyScreen(this, this.cards, this.presets, deckStore, deckRules, theme);
    }
    return screens;
  }

  navigate(name, params) {
    const next = this.screens[name];
    if (!next) return; // 未知路由（如尚未落地的 onlineLobby）：保持现状，不拆当前屏
    if (this.current) this.current.unmount();
    this.current = next;
    const hideTabBar = HIDE_TABBAR_ROUTES.has(name);
    const floatingTabBar = FLOATING_TABBAR_ROUTES.has(name);
    this.tabBar.setVisible(!hideTabBar);
    this.tabBar.setFloating(floatingTabBar);
    if (!hideTabBar && !floatingTabBar) {
      this.tabBar.setActive(name);
    } else if (name === 'home') {
      this.tabBar.setActive('home');
    }
    this.current.mount(this.screenHost, params);
  }
}

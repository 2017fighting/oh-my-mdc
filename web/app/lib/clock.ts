import * as React from "react";

type ClockChannel = {
  now: number;
  listeners: Set<() => void>;
  timer: number | null;
};

const channels = new Map<number, ClockChannel>();
const SERVER_NOW = 0;

function getChannel(interval: number): ClockChannel {
  let channel = channels.get(interval);
  if (!channel) {
    channel = { now: Date.now(), listeners: new Set(), timer: null };
    channels.set(interval, channel);
  }
  return channel;
}

/**
 * useNow 是一个只用来「把相对时间走起来」的时钟。
 *
 * 一屏「3 分钟前」不能挂到用户关掉标签页为止：同一间隔共享一只模块级定时器，
 * 避免外壳、面板、抽屉与维护节各自起轮询；具体文案全部交给 `lib/time` 的那份台阶。
 */
export function useNow(interval = 60_000): number {
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      const channel = getChannel(interval);
      channel.listeners.add(onStoreChange);
      if (channel.timer === null && typeof window !== "undefined") {
        channel.now = Date.now();
        channel.timer = window.setInterval(() => {
          channel.now = Date.now();
          for (const listener of channel.listeners) listener();
        }, interval);
      }
      return () => {
        channel.listeners.delete(onStoreChange);
        if (channel.listeners.size === 0 && channel.timer !== null) {
          window.clearInterval(channel.timer);
          channel.timer = null;
        }
      };
    },
    [interval],
  );

  const getSnapshot = React.useCallback(() => getChannel(interval).now, [interval]);
  return React.useSyncExternalStore(subscribe, getSnapshot, () => SERVER_NOW);
}

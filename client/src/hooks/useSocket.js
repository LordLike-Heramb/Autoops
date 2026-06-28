import { useEffect, useRef } from "react";
import { getSocket } from "../lib/api";

/**
 * Subscribe to one or more Socket.IO events.
 * Automatically unsubscribes on unmount.
 *
 * Usage:
 *   useSocket({
 *     "container:update": (data) => setContainers(data),
 *     "incident:new":     (data) => handleCrash(data),
 *   });
 */
export function useSocket(handlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const socket = getSocket();
    const entries = Object.entries(handlersRef.current);

    // Wrap each handler so we always call the latest version
    const wrappers = entries.map(([event, _]) => {
      const wrapper = (...args) => handlersRef.current[event]?.(...args);
      socket.on(event, wrapper);
      return [event, wrapper];
    });

    return () => {
      wrappers.forEach(([event, wrapper]) => socket.off(event, wrapper));
    };
  }, []); // intentionally empty — we use ref for handlers
}

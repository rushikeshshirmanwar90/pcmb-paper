import { createContext, useContext } from 'react';

/**
 * The room a button floating over the tab screens needs under their content,
 * so the last row scrolls clear of it: Mr. Owl in a student's bottom-right
 * corner (features/mr-owl). 0 elsewhere: other roles' tabs, and the pages
 * pushed over the tabs, which cover the button. Screen (components/kit) adds it.
 */
const FloatingRoom = createContext(0);

export const FloatingRoomProvider = FloatingRoom.Provider;
export const useFloatingRoom = () => useContext(FloatingRoom);

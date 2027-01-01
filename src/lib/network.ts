import NetInfo, { useNetInfo, type NetInfoState } from '@react-native-community/netinfo';

/**
 * Both flags are null while unknown; treat unknown as online so we never block on it.
 * One rule for the UI and the queue: Wi-Fi without internet counts as offline in both.
 */
const online = (s: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>) =>
  s.isConnected !== false && s.isInternetReachable !== false;

export const useIsOnline = (): boolean => online(useNetInfo());

export const isOnline = async (): Promise<boolean> => online(await NetInfo.fetch());

export const onNetworkChange = (fn: (online: boolean) => void) =>
  NetInfo.addEventListener((s) => fn(online(s)));

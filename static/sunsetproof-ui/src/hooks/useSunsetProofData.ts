/**
 * SunsetProof — Data Hook (Phase 0 Scaffold)
 *
 * Owner: Member 4 (Frontend)
 */

import { useEffect, useState } from 'react';
import { GetApiDetailsData, ResolverResponse } from '@sunsetproof/contracts';
import { invokeResolver } from '../api/bridgeClient';
import { MOCK_GET_API_DETAILS_RESPONSE } from '../mocks/paymentApiMocks';

export interface SunsetProofViewState {
  loading: boolean;
  mode: 'LIVE_BRIDGE' | 'SYNTHETIC_MOCK_PREVIEW';
  bridgeStatusMessage: string;
  details: GetApiDetailsData | null;
}

export function useSunsetProofData(
  preferSyntheticPreview: boolean
): SunsetProofViewState {
  const [state, setState] = useState<SunsetProofViewState>({
    loading: true,
    mode: 'SYNTHETIC_MOCK_PREVIEW',
    bridgeStatusMessage: 'Initializing Phase 0 foundation view...',
    details: null
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (preferSyntheticPreview) {
        if (!cancelled && MOCK_GET_API_DETAILS_RESPONSE.ok) {
          setState({
            loading: false,
            mode: 'SYNTHETIC_MOCK_PREVIEW',
            bridgeStatusMessage:
              'Displaying synthetic mock preview using shared @sunsetproof/contracts.',
            details: MOCK_GET_API_DETAILS_RESPONSE.data
          });
        }
        return;
      }

      const response: ResolverResponse<GetApiDetailsData> =
        await invokeResolver('getApiDetails', { apiId: 'payments-v1-legacy' });

      if (cancelled) {
        return;
      }

      if (response.ok) {
        setState({
          loading: false,
          mode: 'LIVE_BRIDGE',
          bridgeStatusMessage: 'Connected to live Forge backend resolver.',
          details: response.data
        });
      } else {
        setState({
          loading: false,
          mode: 'LIVE_BRIDGE',
          bridgeStatusMessage: `Backend resolver returned ${response.error.code}: ${response.error.message}`,
          details: null
        });
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [preferSyntheticPreview]);

  return state;
}

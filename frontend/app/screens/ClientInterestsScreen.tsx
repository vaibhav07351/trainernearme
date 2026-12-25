import React from 'react';

import { OnboardingStep } from '@/components/OnboardingStep';
import { useAuth } from '../contexts/AuthContext';
import { updateClientInterests } from '../services/authService';
import { errorMessage } from '../services/http';

/** Client onboarding: what they train for. The next step (alone or with a coach) opens automatically. */
export default function ClientInterestsScreen(): React.JSX.Element {
  const { user, setUser, signOut } = useAuth();

  return (
    <OnboardingStep
      title="What are you training for?"
      subtitle="Pick one or more. We put these first when you log."
      icon="flame"
      step={{ current: 1, total: 2 }}
      initial={user?.interests}
      onSave={async (codes) => {
        try {
          await setUser(await updateClientInterests(codes));
        } catch (e: unknown) {
          throw new Error(errorMessage(e));
        }
      }}
      onSignOut={() => void signOut()}
    />
  );
}

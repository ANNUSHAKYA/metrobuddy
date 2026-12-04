import React, { useEffect, useRef } from 'react';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthStore } from '../store/useAuthStore';
import callService from '../services/callService';

// Screens
import SplashScreen from '../screens/SplashScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import VerifyOtpScreen from '../screens/auth/VerifyOtpScreen';
import ProfileSetupScreen from '../screens/auth/ProfileSetupScreen';
import HomeScreen from '../screens/main/HomeScreen';
import JourneyCreationScreen from '../screens/main/JourneyCreationScreen';
import MatchingStatusScreen from '../screens/main/MatchingStatusScreen';
import RequestsScreen from '../screens/main/RequestsScreen';
import MutualMatchScreen from '../screens/main/MutualMatchScreen';
import MatchesScreen from '../screens/main/MatchesScreen';
import ChatScreen from '../screens/main/ChatScreen';
import JourneyDetailsScreen from '../screens/main/JourneyDetailsScreen';
import MeetingCoordinationScreen from '../screens/main/MeetingCoordinationScreen';
import JourneyModeScreen from '../screens/main/JourneyModeScreen';
import JourneyCompletedScreen from '../screens/main/JourneyCompletedScreen';
import SafetyCenterScreen from '../screens/main/SafetyCenterScreen';
import ProfileScreen from '../screens/main/ProfileScreen';
import EditProfileScreen from '../screens/main/EditProfileScreen';
import CommuterProfileScreen from '../screens/main/CommuterProfileScreen';
import JourneyHistoryScreen from '../screens/main/JourneyHistoryScreen';
import BlockedUsersScreen from '../screens/main/BlockedUsersScreen';
import SettingsScreen from '../screens/main/SettingsScreen';
import NotificationsScreen from '../screens/main/NotificationsScreen';
import NotificationPreferencesScreen from '../screens/main/NotificationPreferencesScreen';
import BetaFeedbackScreen from '../screens/main/BetaFeedbackScreen';
import VoiceCallScreen from '../screens/call/VoiceCallScreen';
import VideoCallScreen from '../screens/call/VideoCallScreen';
import IncomingCallModal from '../components/call/IncomingCallModal';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { isAuthenticated, user } = useAuthStore();
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    if (isAuthenticated) {
      callService.setNavigationRef(navigationRef);
      callService.initSocketListeners();
    }
  }, [isAuthenticated]);

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Splash">
        {/* Splash screen is the initial brand entrance */}
        <Stack.Screen name="Splash" component={SplashScreen} />

        {!isAuthenticated ? (
          // Auth Stack
          <>
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="VerifyOtp" component={VerifyOtpScreen} />
          </>
        ) : (!user?.anonymousHandle || !user?.hasOnboarded) ? (
          // Profile Setup (Authenticated but no handle or onboarding incomplete)
          <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
        ) : (
          // Main Stack
          <>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="JourneyCreation" component={JourneyCreationScreen} />
            <Stack.Screen name="MatchingStatus" component={MatchingStatusScreen} />
            <Stack.Screen name="Requests" component={RequestsScreen} />
            <Stack.Screen name="MutualMatch" component={MutualMatchScreen} />
            <Stack.Screen name="Matches" component={MatchesScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="JourneyDetails" component={JourneyDetailsScreen} />
            <Stack.Screen name="MeetingCoordination" component={MeetingCoordinationScreen} />
            <Stack.Screen name="JourneyMode" component={JourneyModeScreen} />
            <Stack.Screen name="JourneyCompleted" component={JourneyCompletedScreen} />
            <Stack.Screen name="SafetyCenter" component={SafetyCenterScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} />
            <Stack.Screen name="CommuterProfile" component={CommuterProfileScreen} />
            <Stack.Screen name="JourneyHistory" component={JourneyHistoryScreen} />
            <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="NotificationPreferences" component={NotificationPreferencesScreen} />
            <Stack.Screen name="BetaFeedback" component={BetaFeedbackScreen} />

            {/* 1-to-1 Calling Screens */}
            <Stack.Screen
              name="VoiceCall"
              component={VoiceCallScreen}
              options={{ gestureEnabled: false }}
            />
            <Stack.Screen
              name="VideoCall"
              component={VideoCallScreen}
              options={{ gestureEnabled: false }}
            />
          </>
        )}
      </Stack.Navigator>

      {/* Global Incoming Call Overlay */}
      {isAuthenticated && <IncomingCallModal />}
    </NavigationContainer>
  );
}


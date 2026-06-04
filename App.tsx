import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { DeviceProvider } from './src/contexts/DeviceContext';
import { OfflineQueueProvider, useOfflineQueue } from './src/contexts/OfflineQueueContext';
import SplashScreen from './src/components/SplashScreen';
import DeviceReadyScreen from './src/components/DeviceReadyScreen';
import TermsAndConditionsScreen from './src/components/TermsAndConditionsScreen';
import LoginScreen from './src/components/LoginScreen';
import OTPScreen from './src/components/OTPScreen';
import HomeScreen from './src/components/HomeScreen';
import OrderReceivedScreen from './src/components/OrderReceivedScreen';
import BagScanScreen from './src/components/BagScanScreen';
import OrderOverviewScreen from './src/components/OrderOverviewScreen';
import ActivePickSessionScreen from './src/components/ActivePickSessionScreen';
import OrderCompletionScreen from './src/components/OrderCompletionScreen';
import PhotoInsideBagScreen from './src/components/PhotoInsideBagScreen';
import ScanRackQRScreen from './src/components/ScanRackQRScreen';
import OrderCompleteScreen from './src/components/OrderCompleteScreen';
import TasksScreen from './src/components/TasksScreen';
import ProfileScreen from './src/components/ProfileScreen';
import { Order, orderService } from './src/services/order.service';

type Screen = 'splash' | 'deviceReady' | 'terms' | 'login' | 'otp' | 'home' | 'orderReceived' | 'bagScan' | 'orderOverview' | 'activePickSession' | 'orderCompletion' | 'photoInsideBag' | 'scanRackQR' | 'orderComplete' | 'tasks' | 'profile';

function PendingSyncBanner() {
  try {
    const { pendingCount, isSyncing } = useOfflineQueue();
    if (pendingCount === 0) return null;
    return (
      <View style={syncBannerStyles.banner}>
        <Text style={syncBannerStyles.text}>
          {isSyncing
            ? `Syncing ${pendingCount} item(s)...`
            : `${pendingCount} item(s) pending sync when online`}
        </Text>
      </View>
    );
  } catch {
    return null;
  }
}

const syncBannerStyles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    padding: 8,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#92400E',
    fontSize: 14,
  },
});

function AppContent() {
  const { isAuthenticated, isLoading, logout } = useAuth();
  const [currentScreen, setCurrentScreen] = useState<Screen>('splash');
  const [mobileNumber, setMobileNumber] = useState('');
  const [isSplashComplete, setIsSplashComplete] = useState(false);

  useEffect(() => {
    // Keep splash visible for a fixed minimum duration without restarting
    // the timer when auth restoration finishes.
    const timer = setTimeout(() => {
      setIsSplashComplete(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isSplashComplete || isLoading || currentScreen !== 'splash') {
      return;
    }

    if (isAuthenticated) {
      setCurrentScreen('home');
      return;
    }

    setCurrentScreen('deviceReady');
  }, [currentScreen, isAuthenticated, isLoading, isSplashComplete]);

  // Keep the active route aligned with authentication changes after splash.
  useEffect(() => {
    if (isLoading || currentScreen === 'splash') {
      return;
    }

    const publicScreens: Screen[] = ['deviceReady', 'terms', 'login', 'otp'];

    if (isAuthenticated && publicScreens.includes(currentScreen)) {
      console.log('[App] Session restored/authenticated, navigating to home');
      setCurrentScreen('home');
      return;
    }

    if (!isAuthenticated && !publicScreens.includes(currentScreen)) {
      console.log('[App] User signed out or session expired, navigating to login');
      setCurrentScreen('login');
    }
  }, [isAuthenticated, isLoading, currentScreen]);

  const handleDeviceReadyComplete = () => {
    setCurrentScreen('terms');
  };

  const handleTermsAccept = () => {
    setCurrentScreen('login');
  };

  const handleSendOTP = (mobile: string) => {
    setMobileNumber(mobile);
    setCurrentScreen('otp');
  };

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [pickStartTime, setPickStartTime] = useState<Date | null>(null);
  const [rackLocation, setRackLocation] = useState<string | null>(null);
  const [completedOrderData, setCompletedOrderData] = useState<Order | null>(null);

  const handleOrderReceived = () => {
    setCurrentScreen('orderReceived');
    setSelectedOrder(null); // Reset when going back to order received screen
    setPickStartTime(null);
    setRackLocation(null);
    setCompletedOrderData(null); // Reset completed order data
  };

  const handleStartPicking = (order?: Order) => {
    if (order) {
      setSelectedOrder(order);
    }
    setCurrentScreen('bagScan');
  };

  const handleBackFromBagScan = () => {
    setCurrentScreen('orderReceived');
  };

  const handleScanComplete = () => {
    setCurrentScreen('orderOverview');
  };

  const handleBackFromOrderOverview = () => {
    setCurrentScreen('bagScan');
  };

  const handleStartPickingFromOverview = async () => {
    // Track when picking starts
    const startTime = new Date();
    setPickStartTime(startTime);
    
    // Update order status to "picking" and set startedAt on backend
    if (selectedOrder?.orderId) {
      try {
        await orderService.updateOrderStatus(selectedOrder.orderId, {
          status: 'picking',
        });
        // Note: startedAt should be set by backend when status changes to "picking"
        // If backend doesn't support this, we may need to add it explicitly
      } catch (error) {
        console.error('[App] Failed to update order status to picking:', error);
        // Continue anyway - the local tracking will still work
      }
    }
    
    setCurrentScreen('activePickSession');
  };

  const handleBackFromActivePickSession = () => {
    setCurrentScreen('orderOverview');
    // Reset pick start time if going back
    setPickStartTime(null);
  };

  const [completedItems, setCompletedItems] = useState<any[]>([]);

  const handleOrderComplete = (items: any[]) => {
    setCompletedItems(items);
    setCurrentScreen('orderCompletion');
  };

  const handleCompletionNext = () => {
    setCurrentScreen('photoInsideBag');
  };

  const handleCompletionBack = () => {
    setCurrentScreen('activePickSession');
  };

  const handlePhotoComplete = () => {
    setCurrentScreen('scanRackQR');
  };

  const handleBackFromPhoto = () => {
    setCurrentScreen('orderCompletion');
  };

  const handleRackScanComplete = async (scannedRackLocation?: string) => {
    // Store the rack location
    if (scannedRackLocation) {
      setRackLocation(scannedRackLocation);
    }
    
    // Fetch the completed order data to get actual pickTime and targetTime
    // Note: After rack scan, the order may have been moved to CompletedOrders table,
    // so a 404 is expected and we'll use the existing order data as fallback
    if (selectedOrder?.orderId) {
      try {
        const response = await orderService.getOrder(selectedOrder.orderId);
        if (response.order) {
          setCompletedOrderData(response.order);
        }
      } catch (error: any) {
        // 404 is expected when order is moved to CompletedOrders after rack scan
        // Silently handle it and use existing order data as fallback
        if (error.status !== 404) {
          console.error('[App] Failed to fetch completed order:', error);
        }
        // Continue anyway - will use fallback values from selectedOrder
      }
    }
    
    setCurrentScreen('orderComplete');
  };

  const handleReadyNext = () => {
    // Reset order-related state and move to next-order screen
    setSelectedOrder(null);
    setPickStartTime(null);
    setRackLocation(null);
    setCompletedOrderData(null);
    setCurrentScreen('orderReceived');
  };

  const handleNavigate = (screen: 'home' | 'tasks' | 'profile') => {
    if (screen === 'home') {
      setCurrentScreen('home');
    } else if (screen === 'tasks') {
      setCurrentScreen('tasks');
    } else if (screen === 'profile') {
      setCurrentScreen('profile');
    }
  };

  const handleSignOut = async () => {
    try {
      await logout();
      setCurrentScreen('login');
    } catch (error) {
      console.error('Logout failed:', error);
      // Still navigate to login
    setCurrentScreen('login');
    }
  };

  const handleBackFromRackScan = () => {
    setCurrentScreen('photoInsideBag');
  };

  const handleNotFound = () => {
    // Handle not found action
  };

  const handleScanItem = () => {
    // Handle scan item action
  };

  const handleChangeNumber = () => {
    setCurrentScreen('login');
  };

  const handleResendOTP = () => {
    // Handle resend OTP (to be implemented)
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case 'splash':
        return <SplashScreen />;
      case 'deviceReady':
        return <DeviceReadyScreen onComplete={handleDeviceReadyComplete} />;
      case 'terms':
        return <TermsAndConditionsScreen onAccept={handleTermsAccept} />;
      case 'login':
        return <LoginScreen onSendOTP={handleSendOTP} />;
      case 'otp':
        return (
          <OTPScreen
            mobileNumber={mobileNumber}
            onChangeNumber={handleChangeNumber}
            onResend={handleResendOTP}
          />
        );
      case 'home':
        return (
          <HomeScreen
            onOrderReceived={handleOrderReceived}
            onNavigate={handleNavigate}
          />
        );
      case 'tasks':
        return <TasksScreen onNavigate={handleNavigate} />;
      case 'profile':
        return (
          <ProfileScreen
            onNavigate={handleNavigate}
            onSignOut={handleSignOut}
            screenActive={currentScreen === 'profile'}
          />
        );
      case 'orderReceived':
        return (
          <OrderReceivedScreen
            onStartPicking={handleStartPicking}
            onNavigate={handleNavigate}
          />
        );
      case 'bagScan':
        return (
          <BagScanScreen
            orderId={selectedOrder?.orderId || "ORD-45621"}
            itemCount={selectedOrder?.itemCount || 18}
            zone={selectedOrder?.zone || "Zone B"}
            onBack={handleBackFromBagScan}
            onStartScan={handleScanComplete}
            onToggleLight={() => {
              // Handle light toggle
            }}
            onManualEntry={() => {
              // Handle manual entry
            }}
          />
        );
      case 'orderOverview':
        return (
          <OrderOverviewScreen
            orderId={selectedOrder?.orderId || "ORD-45621"}
            itemCount={selectedOrder?.itemCount || 18}
            zone={selectedOrder?.zone || "Zone B"}
            order={selectedOrder || undefined}
            onBack={handleBackFromOrderOverview}
            onStartPicking={handleStartPickingFromOverview}
          />
        );
      case 'activePickSession':
        return (
          <ActivePickSessionScreen
            orderId={selectedOrder?.orderId || "ORD-45621"}
            itemCount={selectedOrder?.itemCount || 18}
            zone={selectedOrder?.zone || "Zone B"}
            onBack={handleBackFromActivePickSession}
            onNotFound={handleNotFound}
            onScanItem={handleScanItem}
            onOrderComplete={handleOrderComplete}
          />
        );
      case 'orderCompletion':
        return (
          <OrderCompletionScreen
            orderId={selectedOrder?.orderId || "ORD-45621"}
            itemCount={selectedOrder?.itemCount || 18}
            zone={selectedOrder?.zone || "Zone B"}
            completedItems={completedItems}
            onBack={handleCompletionBack}
            onComplete={handleCompletionNext}
          />
        );
      case 'photoInsideBag':
        return (
          <PhotoInsideBagScreen
            orderId={selectedOrder?.orderId || "ORD-45621"}
            itemCount={selectedOrder?.itemCount || 18}
            bagId="BAG-001"
            onBack={handleBackFromPhoto}
            onComplete={handlePhotoComplete}
          />
        );
      case 'scanRackQR':
        return (
          <ScanRackQRScreen
            orderId={selectedOrder?.orderId || "ORD-45621"}
            bagId="BAG-001"
            rackLocation="Rack D1-Slot 3"
            riderName="Rider Rohan"
            pickStartTime={pickStartTime}
            onBack={handleBackFromRackScan}
            onScanComplete={handleRackScanComplete}
          />
        );
      case 'orderComplete':
        // Use completed order data if available, otherwise fall back to selected order
        const orderData = completedOrderData || selectedOrder;
        
        // Calculate pick time in seconds
        // Priority: 1) pickTime from completed order (in minutes), 2) calculate from pickStartTime, 3) fallback
        let calculatedPickTimeInSeconds: number;
        if (orderData?.pickTime !== undefined && orderData.pickTime !== null) {
          // Backend stores pickTime in minutes, convert to seconds
          calculatedPickTimeInSeconds = Math.round(orderData.pickTime * 60);
        } else if (pickStartTime) {
          // Calculate from pickStartTime if available
          calculatedPickTimeInSeconds = Math.round((new Date().getTime() - pickStartTime.getTime()) / 1000);
        } else {
          // Fallback: try to calculate from startedAt if available
          if (orderData?.startedAt) {
            const startTime = new Date(orderData.startedAt).getTime();
            const completedTime = orderData.completedAt ? new Date(orderData.completedAt).getTime() : new Date().getTime();
            calculatedPickTimeInSeconds = Math.round((completedTime - startTime) / 1000);
          } else {
            // Last resort fallback
            calculatedPickTimeInSeconds = 75;
          }
        }
        
        // Get target time from order (convert from minutes to seconds)
        // Backend stores targetTime in minutes, UI displays in seconds
        const targetTimeInSeconds = orderData?.targetTime
          ? Math.round(orderData.targetTime * 60)
          : 1680; // Fallback to default (28 minutes = 1680 seconds)
        
        return (
          <OrderCompleteScreen
            orderId={orderData?.orderId || "ORD-45621"}
            rackLocation={rackLocation || "RACK-D1-SLOT3"}
            pickTime={calculatedPickTimeInSeconds}
            targetTime={targetTimeInSeconds}
            onReadyNext={handleReadyNext}
          />
        );
      default:
        return <SplashScreen />;
    }
  };

  return (
    <>
      <PendingSyncBanner />
      {renderScreen()}
      <StatusBar
        style={
          currentScreen === 'splash' ? 'light' : 'dark'
        }
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DeviceProvider>
        <OfflineQueueProvider>
          <AppContent />
        </OfflineQueueProvider>
      </DeviceProvider>
    </AuthProvider>
  );
}

import { useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { LocationData, UseGeolocationReturn } from '@/hooks/use-geolocation';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { LocateFixed, MapPin, AlertCircle } from 'lucide-react';

interface LocationTrackerProps {
  userId?: string;
  userPhone?: string;
  autoTrack?: boolean;
  showButton?: boolean;
  className?: string;
  geolocation: UseGeolocationReturn;
}

export function LocationTracker({ userId, userPhone, autoTrack = false, showButton = true, className = "", geolocation }: LocationTrackerProps) {
  const { toast } = useToast();
  const { 
    location, 
    error, 
    loading, 
    getCurrentLocation, 
    watchLocation, 
    stopWatching, 
    isWatching, 
    isSupported 
  } = geolocation;

  const updateLocationMutation = useMutation({
    mutationFn: async (locationData: LocationData) => {
      if (!userId) {
        throw new Error('User ID is required to update location');
      }
      
      const response = await apiRequest("PUT", `/api/users/${userId}/location`, {
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        userPhone: userPhone
      });
      return response.json();
    },
    onSuccess: () => {
      toast({ 
        title: "Location updated",
        description: "Your current location has been saved successfully"
      });
    },
    onError: (error: any) => {
      console.error('Failed to update location:', error);
      toast({ 
        title: "Location update failed",
        description: error?.message || "Could not save your location",
        variant: "destructive"
      });
    }
  });

  // Auto-update location when it changes
  useEffect(() => {
    if (location && userId) {
      updateLocationMutation.mutate(location);
    }
  }, [location, userId]);

  // Start auto-tracking if enabled
  useEffect(() => {
    if (autoTrack && isSupported) {
      watchLocation();
      return () => stopWatching();
    }
  }, [autoTrack, isSupported, watchLocation, stopWatching]);

  const handleGetLocation = () => {
    if (!isSupported) {
      toast({
        title: "Location not supported",
        description: "Your browser doesn't support location services",
        variant: "destructive"
      });
      return;
    }

    if (!userId) {
      toast({
        title: "Login required",
        description: "Please log in to update your location",
        variant: "destructive"
      });
      return;
    }

    getCurrentLocation();
  };

  const handleToggleTracking = () => {
    if (isWatching) {
      stopWatching();
      toast({
        title: "Location tracking stopped",
        description: "We're no longer tracking your location"
      });
    } else {
      if (!userId) {
        toast({
          title: "Login required",
          description: "Please log in to enable location tracking",
          variant: "destructive"
        });
        return;
      }
      watchLocation();
      toast({
        title: "Location tracking started",
        description: "We'll update your location automatically"
      });
    }
  };

  // Show location error
  useEffect(() => {
    if (error) {
      toast({
        title: "Location error",
        description: error.message,
        variant: "destructive"
      });
    }
  }, [error, toast]);

  if (!showButton) {
    return null;
  }

  return (
    <div className={`flex gap-2 ${className}`}>
      {/* Get Current Location Button */}
      <Button
        size="icon"
        data-testid="button-current-location"
        className="bg-white dark:bg-card text-primary shadow-lg border border-border"
        onClick={handleGetLocation}
        disabled={loading || updateLocationMutation.isPending}
      >
        {loading || updateLocationMutation.isPending ? (
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-primary border-t-transparent" />
        ) : error ? (
          <AlertCircle className="h-5 w-5 text-destructive" />
        ) : (
          <LocateFixed className="h-5 w-5" />
        )}
      </Button>

      {/* Toggle Auto-tracking Button */}
      <Button
        size="icon"
        data-testid="button-toggle-tracking"
        className={`shadow-lg border ${
          isWatching 
            ? "bg-primary text-primary-foreground" 
            : "bg-white dark:bg-card text-muted-foreground border-border"
        }`}
        onClick={handleToggleTracking}
        disabled={!isSupported || loading}
      >
        <MapPin className={`h-5 w-5 ${isWatching ? 'animate-pulse' : ''}`} />
      </Button>
    </div>
  );
}

export function LocationDisplay({ location, className = "" }: { location: LocationData | null; className?: string }) {
  if (!location) {
    return (
      <div className={`text-sm text-muted-foreground ${className}`}>
        Location not available
      </div>
    );
  }

  return (
    <div className={`text-sm space-y-1 ${className}`} data-testid="location-display">
      <div className="flex items-center gap-1">
        <MapPin className="h-4 w-4 text-primary" />
        <span className="font-medium">Current Location</span>
      </div>
      <div className="text-muted-foreground">
        <div>Lat: {location.latitude.toFixed(6)}</div>
        <div>Lng: {location.longitude.toFixed(6)}</div>
        {location.accuracy && (
          <div>Accuracy: ±{Math.round(location.accuracy)}m</div>
        )}
      </div>
      <div className="text-xs text-muted-foreground">
        Updated: {new Date(location.timestamp).toLocaleTimeString()}
      </div>
    </div>
  );
}
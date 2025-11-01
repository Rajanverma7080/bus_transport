import { useState, useEffect, useCallback } from 'react';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp: number;
}

export interface LocationError {
  code: number;
  message: string;
}

export interface UseGeolocationReturn {
  location: LocationData | null;
  error: LocationError | null;
  loading: boolean;
  getCurrentLocation: () => void;
  watchLocation: () => void;
  stopWatching: () => void;
  isWatching: boolean;
  isSupported: boolean;
}

export function useGeolocation(): UseGeolocationReturn {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [error, setError] = useState<LocationError | null>(null);
  const [loading, setLoading] = useState(false);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [isWatching, setIsWatching] = useState(false);

  const isSupported = 'geolocation' in navigator;

  const handleSuccess = useCallback((position: GeolocationPosition) => {
    const locationData: LocationData = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      timestamp: position.timestamp,
    };
    
    setLocation(locationData);
    setError(null);
    setLoading(false);
  }, []);

  const handleError = useCallback((err: GeolocationPositionError) => {
    const errorData: LocationError = {
      code: err.code,
      message: getErrorMessage(err.code),
    };
    
    setError(errorData);
    setLoading(false);
  }, []);

  const getCurrentLocation = useCallback(() => {
    if (!isSupported) {
      setError({
        code: 0,
        message: 'Geolocation is not supported by this browser.'
      });
      return;
    }

    setLoading(true);
    setError(null);

    const options: PositionOptions = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000, // Cache for 1 minute
    };

    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, options);
  }, [isSupported, handleSuccess, handleError]);

  const watchLocation = useCallback(() => {
    if (!isSupported || isWatching) return;

    setError(null);
    setIsWatching(true);

    const options: PositionOptions = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000, // Cache for 30 seconds when watching
    };

    const id = navigator.geolocation.watchPosition(
      handleSuccess,
      handleError,
      options
    );

    setWatchId(id);
  }, [isSupported, isWatching, handleSuccess, handleError]);

  const stopWatching = useCallback(() => {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
      setIsWatching(false);
    }
  }, [watchId]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [watchId]);

  return {
    location,
    error,
    loading,
    getCurrentLocation,
    watchLocation,
    stopWatching,
    isWatching,
    isSupported,
  };
}

function getErrorMessage(code: number): string {
  switch (code) {
    case 1:
      return 'Permission denied. Please allow location access to use this feature.';
    case 2:
      return 'Position unavailable. Location information is not available.';
    case 3:
      return 'Timeout. The request to get user location timed out.';
    default:
      return 'An unknown error occurred while retrieving location.';
  }
}
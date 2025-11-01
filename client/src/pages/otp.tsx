import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export default function OTP() {
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [countdown, setCountdown] = useState(30);
  const [userName, setUserName] = useState("");
  const [showNameInput, setShowNameInput] = useState(false);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const phone = localStorage.getItem('phone') || '+91 XXXXXXXXXX';
  
  const verifyOtpMutation = useMutation({
    mutationFn: async ({ phone, otpCode, userName }: { phone: string; otpCode: string; userName?: string }) => {
      const response = await apiRequest("POST", `/api/otp/verify`, { phone, otpCode, userName });
      return response.json();
    },
    onSuccess: (data: any) => {
      if (data?.requiresName) {
        // Show name input for new users
        setShowNameInput(true);
        toast({ 
          title: "Name required",
          description: "Please enter your name to complete registration",
          variant: "default"
        });
      } else {
        // Complete verification success
        toast({ title: "OTP verified successfully" });
        // Store user info for the app
        if (data?.user) {
          localStorage.setItem('currentUser', JSON.stringify(data.user));
        }
        setLocation("/home");
      }
    },
    onError: (error: any) => {
      toast({ 
        title: "Verification failed",
        description: error?.message || "Invalid or expired OTP",
        variant: "destructive"
      });
    }
  });
  
  const resendOtpMutation = useMutation({
    mutationFn: async (phone: string) => {
      const response = await apiRequest("POST", `/api/otp/send`, { phone });
      return response.json();
    },
    onSuccess: (data: any) => {
      toast({ title: "OTP resent successfully" });
      setCountdown(30);
      // Clear current OTP
      setOtp(["", "", "", "", "", ""]);
      inputRefs.current[0]?.focus();
      
      // In development, show the OTP code
      if (data?.otpCode) {
        console.log(`Development OTP: ${data.otpCode}`);
        setTimeout(() => {
          toast({ title: `Development OTP: ${data.otpCode}`, description: "Check console for OTP code" });
        }, 1000);
      }
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to resend OTP",
        description: error?.message || "Please try again",
        variant: "destructive"
      });
    }
  });

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) return;
    
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOTP = () => {
    const otpValue = otp.join('');
    if (otpValue.length !== 6) {
      toast({ 
        title: "Please enter complete OTP",
        variant: "destructive"
      });
      return;
    }
    
    if (showNameInput && !userName.trim()) {
      toast({ 
        title: "Please enter your name",
        variant: "destructive"
      });
      return;
    }
    
    verifyOtpMutation.mutate({ phone, otpCode: otpValue, userName: showNameInput ? userName.trim() : undefined });
  };

  const handleResendOTP = () => {
    if (countdown === 0 && !resendOtpMutation.isPending) {
      resendOtpMutation.mutate(phone);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center justify-between p-6">
        <Button 
          variant="ghost" 
          size="icon"
          data-testid="button-back"
          onClick={() => setLocation("/login")}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-xl font-semibold">Verify OTP</h1>
        <div></div>
      </div>
      
      <div className="flex-1 px-6 pt-8">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold mb-2">Enter OTP</h2>
          <p className="text-muted-foreground">
            We sent a code to <span className="font-medium">{phone}</span>
          </p>
        </div>
        
        <div className="space-y-6">
          <div className="flex justify-center space-x-3">
            {otp.map((digit, index) => (
              <Input
                key={index}
                data-testid={`input-otp-${index}`}
                ref={(el) => (inputRefs.current[index] = el)}
                type="text"
                value={digit}
                onChange={(e) => handleOtpChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className="w-12 h-12 text-center text-lg font-semibold"
                maxLength={1}
              />
            ))}
          </div>
          
          {showNameInput && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">Your Name</Label>
              <Input
                data-testid="input-username"
                type="text"
                placeholder="Enter your full name"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full"
              />
            </div>
          )}
          
          <div className="text-center">
            <p className="text-sm text-muted-foreground mb-2">Didn't receive the code?</p>
            <Button
              variant="link"
              data-testid="button-resend-otp"
              onClick={handleResendOTP}
              disabled={countdown > 0 || resendOtpMutation.isPending}
              className="text-primary font-medium p-0"
            >
              {resendOtpMutation.isPending ? "Resending..." : "Resend OTP"} {countdown > 0 && (
                <span className="text-muted-foreground ml-1">({countdown}s)</span>
              )}
            </Button>
          </div>
          
          <Button 
            data-testid="button-verify-otp"
            onClick={handleVerifyOTP}
            disabled={verifyOtpMutation.isPending}
            className="w-full py-3 font-semibold"
          >
            {verifyOtpMutation.isPending ? "Verifying..." : "Verify & Continue"}
          </Button>
        </div>
      </div>
    </div>
  );
}

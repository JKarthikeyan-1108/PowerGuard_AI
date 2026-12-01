package com.powerguard.app.data.models;

import com.google.gson.annotations.SerializedName;

/**
 * Request and response DTOs for /api/auth/* endpoints.
 */
public final class AuthModels {

    private AuthModels() {}

    public static class LoginRequest {
        @SerializedName("email")
        public final String email;

        @SerializedName("password")
        public final String password;

        public LoginRequest(String email, String password) {
            this.email = email;
            this.password = password;
        }
    }

    public static class RegisterRequest {
        @SerializedName("email")
        public final String email;

        @SerializedName("password")
        public final String password;

        @SerializedName("firstName")
        public final String firstName;

        @SerializedName("lastName")
        public final String lastName;

        @SerializedName("phone")
        public final String phone;

        @SerializedName("address")
        public final String address;

        @SerializedName("city")
        public final String city;

        @SerializedName("state")
        public final String state;

        @SerializedName("zipCode")
        public final String zipCode;

        public RegisterRequest(
                String email,
                String password,
                String firstName,
                String lastName,
                String phone,
                String address,
                String city,
                String state,
                String zipCode
        ) {
            this.email = email;
            this.password = password;
            this.firstName = firstName;
            this.lastName = lastName;
            this.phone = phone;
            this.address = address;
            this.city = city;
            this.state = state;
            this.zipCode = zipCode;
        }
    }

    public static class GoogleLoginRequest {
        @SerializedName("idToken")
        public final String idToken;

        public GoogleLoginRequest(String idToken) {
            this.idToken = idToken;
        }
    }

    public static class SendOtpRequest {
        @SerializedName("phone")
        public final String phone;

        public SendOtpRequest(String phone) {
            this.phone = phone;
        }
    }

    public static class VerifyOtpRequest {
        @SerializedName("phone")
        public final String phone;

        @SerializedName("code")
        public final String code;

        public VerifyOtpRequest(String phone, String code) {
            this.phone = phone;
            this.code = code;
        }
    }

    public static class ForgotPasswordRequest {
        @SerializedName("email")
        public final String email;

        public ForgotPasswordRequest(String email) {
            this.email = email;
        }
    }

    public static class ResetPasswordRequest {
        @SerializedName("token")
        public final String token;

        @SerializedName("newPassword")
        public final String newPassword;

        public ResetPasswordRequest(String token, String newPassword) {
            this.token = token;
            this.newPassword = newPassword;
        }
    }

    public static class LogoutRequest {
        @SerializedName("refreshToken")
        public final String refreshToken;

        public LogoutRequest(String refreshToken) {
            this.refreshToken = refreshToken;
        }
    }

    public static class AuthPayload {
        @SerializedName("user")
        private User user;

        @SerializedName("accessToken")
        private String accessToken;

        @SerializedName("refreshToken")
        private String refreshToken;

        public User getUser() {
            return user;
        }

        public String getAccessToken() {
            return accessToken;
        }

        public String getRefreshToken() {
            return refreshToken;
        }
    }

    public static class MessageResponse {
        @SerializedName("success")
        private boolean success;

        @SerializedName("message")
        private String message;

        public boolean isSuccess() {
            return success;
        }

        public String getMessage() {
            return message;
        }
    }
}

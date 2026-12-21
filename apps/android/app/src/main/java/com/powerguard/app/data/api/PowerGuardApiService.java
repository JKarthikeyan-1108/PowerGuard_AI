package com.powerguard.app.data.api;

import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.data.models.ApiResponse;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.data.models.HealthStatus;
import com.powerguard.app.data.models.User;
import com.powerguard.app.data.models.UtilityModels;

import java.util.List;

import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Path;
import retrofit2.http.Query;

/**
 * Centralized Retrofit interface for PowerGuard Express backend (/api/*).
 */
public interface PowerGuardApiService {

    @GET("health")
    Call<HealthStatus> getHealth();

    // ── Auth ──────────────────────────────────────────────
    @POST("auth/login")
    Call<ApiResponse<AuthModels.AuthPayload>> login(@Body AuthModels.LoginRequest request);

    @POST("auth/register")
    Call<ApiResponse<AuthModels.AuthPayload>> register(@Body AuthModels.RegisterRequest request);

    @POST("auth/google")
    Call<ApiResponse<AuthModels.AuthPayload>> googleLogin(@Body AuthModels.GoogleLoginRequest request);

    @POST("auth/phone/send-otp")
    Call<AuthModels.MessageResponse> sendPhoneOtp(@Body AuthModels.SendOtpRequest request);

    @POST("auth/phone/verify-otp")
    Call<ApiResponse<AuthModels.AuthPayload>> verifyPhoneOtp(@Body AuthModels.VerifyOtpRequest request);

    @POST("auth/forgot-password")
    Call<AuthModels.MessageResponse> forgotPassword(@Body AuthModels.ForgotPasswordRequest request);

    @POST("auth/reset-password")
    Call<AuthModels.MessageResponse> resetPassword(@Body AuthModels.ResetPasswordRequest request);

    @POST("auth/change-password")
    Call<AuthModels.MessageResponse> changePassword(@Body ConsumerModels.ChangePasswordRequest request);

    @POST("auth/logout")
    Call<AuthModels.MessageResponse> logout(@Body AuthModels.LogoutRequest request);

    @GET("auth/profile")
    Call<ApiResponse<User>> getProfile();

    @DELETE("auth/me")
    Call<AuthModels.MessageResponse> deleteMyAccount();

    // ── Consumer & Analytics ──────────────────────────────
    @GET("analytics/overview")
    Call<ApiResponse<ConsumerModels.DashboardOverview>> getAnalyticsOverview();

    @GET("analytics/consumer/realtime-power")
    Call<ApiResponse<List<ConsumerModels.RealtimePowerPoint>>> getConsumerRealtimePower();

    @GET("analytics/consumer/consumption")
    Call<ApiResponse<List<ConsumerModels.ConsumptionPoint>>> getConsumerConsumption();

    @GET("analytics/consumer/bills")
    Call<ApiResponse<List<ConsumerModels.BillChartPoint>>> getConsumerBillHistoryChart();

    @GET("analytics/consumer/recommendations")
    Call<ApiResponse<ConsumerModels.RecommendationsPayload>> getConsumerRecommendations();

    @GET("meters/{id}/readings")
    Call<ApiResponse<List<ConsumerModels.MeterReading>>> getMeterReadings(
            @Path("id") String meterId,
            @Query("days") int days
    );

    @GET("alerts")
    Call<ApiResponse<List<ConsumerModels.AlertItem>>> getAlerts();

    @GET("billing/consumer/{consumerId}")
    Call<ApiResponse<List<ConsumerModels.BillItem>>> getConsumerBills(@Path("consumerId") String consumerId);

    @GET("billing/consumer/{consumerId}/predict")
    Call<ApiResponse<ConsumerModels.EBillPredictionPayload>> predictConsumerEBill(
            @Path("consumerId") String consumerId
    );

    @GET("billing/predict")
    Call<ApiResponse<ConsumerModels.EBillPredictionPayload>> predictMyEBill();

    @GET("billing/tariffs")
    Call<ApiResponse<List<ConsumerModels.TariffPlan>>> getTariffPlans();

    // ── Notifications & Copilot ───────────────────────────
    @GET("notifications/preferences")
    Call<ApiResponse<ConsumerModels.NotificationPreference>> getNotificationPreferences();

    @PATCH("notifications/preferences")
    Call<ApiResponse<ConsumerModels.NotificationPreference>> updateNotificationPreferences(
            @Body ConsumerModels.NotificationPreference preference
    );

    @POST("notifications/fcm-token")
    Call<AuthModels.MessageResponse> registerFcmToken(@Body java.util.Map<String, String> body);

    @POST("copilot/chat")
    Call<ApiResponse<ConsumerModels.CopilotChatResponse>> chatWithCopilot(
            @Body ConsumerModels.CopilotChatRequest request
    );

    // ── Utility Officer ───────────────────────────────────
    @GET("consumers")
    Call<ApiResponse<List<UtilityModels.ConsumerDirectoryItem>>> getConsumers(
            @Query("search") String search,
            @Query("limit") int limit
    );

    @GET("consumers/{id}")
    Call<ApiResponse<UtilityModels.ConsumerDirectoryItem>> getConsumerById(@Path("id") String consumerId);

    @GET("meters")
    Call<ApiResponse<List<UtilityModels.MeterItem>>> getMeters(@Query("limit") int limit);

    @PUT("alerts/{id}/status")
    Call<ApiResponse<ConsumerModels.AlertItem>> updateAlertStatus(
            @Path("id") String alertId,
            @Body UtilityModels.UpdateAlertStatusRequest request
    );

    @GET("transformers")
    Call<ApiResponse<List<UtilityModels.TransformerItem>>> getTransformers(@Query("limit") int limit);

    @GET("analytics/theft-heatmap")
    Call<ApiResponse<List<UtilityModels.TheftHeatmapPoint>>> getTheftHeatmap();

    @GET("analytics/utility/charts")
    Call<ApiResponse<UtilityModels.UtilityChartsPayload>> getUtilityCharts();

    @GET("incidents")
    Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentPage>> getIncidents(@Query("status") String status);

    @GET("incidents/{id}")
    Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentItem>> getIncidentById(@Path("id") String id);

    @POST("incidents")
    Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentItem>> createIncident(
            @Body UtilityModels.CreateIncidentRequest request
    );

    @PATCH("incidents/{id}")
    Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentItem>> updateIncident(
            @Path("id") String id,
            @Body UtilityModels.UpdateIncidentRequest request
    );

    @POST("incidents/{id}/comments")
    Call<UtilityModels.IncidentEnvelope<UtilityModels.IncidentComment>> addIncidentComment(
            @Path("id") String id,
            @Body UtilityModels.AddCommentRequest request
    );

    @GET("integration/web/export/alerts")
    Call<ResponseBody> exportAlertsCsv();

    // ── Admin ─────────────────────────────────────────────
    @GET("users")
    Call<ApiResponse<List<User>>> getUsers(
            @Query("role") String role,
            @Query("search") String search,
            @Query("limit") int limit
    );

    @PATCH("users/{id}/suspend")
    Call<AuthModels.MessageResponse> suspendUser(@Path("id") String userId);

    @PATCH("users/{id}/activate")
    Call<AuthModels.MessageResponse> activateUser(@Path("id") String userId);

    @DELETE("users/{id}")
    Call<AuthModels.MessageResponse> deleteUser(@Path("id") String userId);

    @PUT("meters/{id}/status")
    Call<ApiResponse<UtilityModels.MeterItem>> updateMeterStatus(
            @Path("id") String meterId,
            @Body AdminModels.UpdateMeterStatusRequest request
    );

    @POST("devices/{id}/restart")
    Call<AdminModels.DeviceActionResponse> restartDevice(@Path("id") String meterId);

    @GET("devices/{id}/logs")
    Call<AdminModels.DeviceLogEnvelope<AdminModels.DeviceLogsData>> getDeviceLogs(@Path("id") String meterId);

    @GET("audit-logs")
    Call<ApiResponse<List<AdminModels.AuditLogItem>>> getAuditLogs(@Query("limit") int limit);

    @GET("system/settings")
    Call<ApiResponse<List<AdminModels.SystemSettingItem>>> getSystemSettings();

    @GET("monitoring/dashboard")
    Call<ApiResponse<AdminModels.HealthDashboard>> getMonitoringDashboard();
}

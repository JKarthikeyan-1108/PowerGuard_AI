package com.powerguard.app.data.models;

import com.google.gson.annotations.SerializedName;

import java.util.List;

/**
 * Authenticated user model aligned with Express /api/auth/* responses.
 * Supports both single `role` (login/register) and `roles` list (/profile).
 */
public class User {

    @SerializedName("id")
    private String id;

    @SerializedName("email")
    private String email;

    @SerializedName("firstName")
    private String firstName;

    @SerializedName("lastName")
    private String lastName;

    @SerializedName("phone")
    private String phone;

    @SerializedName("role")
    private String role;

    @SerializedName("roles")
    private List<RoleItem> roles;

    @SerializedName("avatar")
    private String avatar;

    @SerializedName("status")
    private String status;

    @SerializedName("consumerProfile")
    private ConsumerProfileSummary consumerProfile;

    @SerializedName("utilityOfficer")
    private UtilityOfficerSummary utilityOfficer;

    public static class RoleItem {
        @SerializedName("id")
        private String id;

        @SerializedName("name")
        private String name;

        public String getId() {
            return id;
        }

        public String getName() {
            return name;
        }
    }

    public static class ConsumerProfileSummary {
        @SerializedName("id")
        private String id;

        @SerializedName("accountNumber")
        private String accountNumber;

        @SerializedName("address")
        private String address;

        @SerializedName("city")
        private String city;

        @SerializedName("state")
        private String state;

        @SerializedName("zipCode")
        private String zipCode;

        @SerializedName("tariffRate")
        private double tariffRate;

        @SerializedName("connectionType")
        private String connectionType;

        @SerializedName("meters")
        private List<MeterSummary> meters;

        public String getId() { return id; }
        public String getAccountNumber() { return accountNumber; }
        public String getAddress() { return address; }
        public String getCity() { return city; }
        public String getState() { return state; }
        public String getZipCode() { return zipCode; }
        public double getTariffRate() { return tariffRate; }
        public String getConnectionType() { return connectionType; }
        public List<MeterSummary> getMeters() { return meters; }
    }

    public static class UtilityOfficerSummary {
        @SerializedName("id")
        private String id;

        @SerializedName("employeeId")
        private String employeeId;

        @SerializedName("department")
        private String department;

        @SerializedName("designation")
        private String designation;

        @SerializedName("jurisdiction")
        private String jurisdiction;

        public String getId() { return id; }
        public String getEmployeeId() { return employeeId; }
        public String getDepartment() { return department; }
        public String getDesignation() { return designation; }
        public String getJurisdiction() { return jurisdiction; }
    }

    public static class MeterSummary {
        @SerializedName("id")
        private String id;

        @SerializedName("serialNumber")
        private String serialNumber;

        @SerializedName("status")
        private String status;

        @SerializedName("type")
        private String type;

        public String getId() { return id; }
        public String getSerialNumber() { return serialNumber; }
        public String getStatus() { return status; }
        public String getType() { return type; }
    }

    public String getId() { return id; }
    public String getEmail() { return email; }
    public String getFirstName() { return firstName; }
    public String getLastName() { return lastName; }

    public String getFullName() {
        String f = firstName != null ? firstName : "";
        String l = lastName != null ? lastName : "";
        String combined = (f + " " + l).trim();
        return combined.isEmpty() ? (email != null ? email : "PowerGuard User") : combined;
    }

    public String getPhone() { return phone; }

    public String getRole() {
        if (role != null && !role.isEmpty()) {
            return role;
        }
        if (roles != null && !roles.isEmpty() && roles.get(0).getName() != null) {
            return roles.get(0).getName();
        }
        return "CONSUMER";
    }

    public UserRole getUserRole() { return UserRole.fromString(getRole()); }
    public String getAvatar() { return avatar; }
    public String getStatus() { return status; }
    public ConsumerProfileSummary getConsumerProfile() { return consumerProfile; }
    public UtilityOfficerSummary getUtilityOfficer() { return utilityOfficer; }
}

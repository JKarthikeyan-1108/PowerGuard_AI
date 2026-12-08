package com.powerguard.app;

import static org.junit.Assert.assertEquals;

import com.powerguard.app.data.api.ApiErrorParser;

import org.junit.Test;

import java.net.ConnectException;
import java.net.SocketTimeoutException;

import okhttp3.MediaType;
import okhttp3.ResponseBody;
import retrofit2.Response;

public class ApiErrorParserTest {

    @Test
    public void parsesExpressErrorEnvelope() {
        ResponseBody body = ResponseBody.create(
                "{\"success\":false,\"error\":\"Invalid email or password\"}",
                MediaType.get("application/json")
        );
        Response<Object> response = Response.error(401, body);
        assertEquals("Invalid email or password", ApiErrorParser.parse(response));
    }

    @Test
    public void parsesNetworkExceptions() {
        assertEquals(
                "Cannot reach PowerGuard server. Check your connection.",
                ApiErrorParser.parseThrowable(new ConnectException("Connection refused"))
        );
        assertEquals(
                "Server request timed out. Please try again.",
                ApiErrorParser.parseThrowable(new SocketTimeoutException("timeout"))
        );
    }

    @Test
    public void parsesDatabaseUnavailable503() {
        ResponseBody emptyBody = ResponseBody.create("", MediaType.get("application/json"));
        Response<Object> response = Response.error(503, emptyBody);
        assertEquals(
                "PowerGuard backend database is currently unavailable. Please try again shortly.",
                ApiErrorParser.parse(response)
        );
    }
}

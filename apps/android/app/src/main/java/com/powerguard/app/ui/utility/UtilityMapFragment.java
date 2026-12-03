package com.powerguard.app.ui.utility;

import android.graphics.Color;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.google.android.gms.maps.CameraUpdateFactory;
import com.google.android.gms.maps.GoogleMap;
import com.google.android.gms.maps.OnMapReadyCallback;
import com.google.android.gms.maps.SupportMapFragment;
import com.google.android.gms.maps.model.BitmapDescriptorFactory;
import com.google.android.gms.maps.model.CircleOptions;
import com.google.android.gms.maps.model.LatLng;
import com.google.android.gms.maps.model.MarkerOptions;
import com.powerguard.app.R;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.FragmentUtilityMapBinding;
import com.powerguard.app.viewmodel.UtilityViewModel;

import java.util.List;
import java.util.Locale;

/**
 * Geographic theft risk map (Google Maps SDK) + Transformer load & health list.
 */
public class UtilityMapFragment extends Fragment implements OnMapReadyCallback {

    private FragmentUtilityMapBinding binding;
    private UtilityViewModel viewModel;
    private TransformerAdapter transformerAdapter;
    @Nullable
    private GoogleMap googleMap;

    @Nullable
    @Override
    public View onCreateView(
            @NonNull LayoutInflater inflater,
            @Nullable ViewGroup container,
            @Nullable Bundle savedInstanceState
    ) {
        binding = FragmentUtilityMapBinding.inflate(inflater, container, false);
        return binding.getRoot();
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        viewModel = new ViewModelProvider(requireActivity()).get(UtilityViewModel.class);

        transformerAdapter = new TransformerAdapter(t -> {
            if (googleMap != null && (t.latitude != 0 || t.longitude != 0)) {
                googleMap.animateCamera(CameraUpdateFactory.newLatLngZoom(new LatLng(t.latitude, t.longitude), 15f));
            }
        });
        binding.rvTransformers.setLayoutManager(new LinearLayoutManager(requireContext()));
        binding.rvTransformers.setAdapter(transformerAdapter);

        SupportMapFragment mapFragment = (SupportMapFragment) getChildFragmentManager()
                .findFragmentById(R.id.utilityGoogleMap);
        if (mapFragment != null) {
            mapFragment.getMapAsync(this);
        }

        observeViewModel();
        viewModel.loadMapAndTransformers();
    }

    @Override
    public void onMapReady(@NonNull GoogleMap map) {
        this.googleMap = map;
        map.getUiSettings().setZoomControlsEnabled(true);
        renderMapOverlays();
    }

    private void observeViewModel() {
        viewModel.getTransformersState().observe(getViewLifecycleOwner(), res -> {
            if (res == null) return;
            if (res.status == Resource.Status.LOADING) {
                binding.utilityMapStateView.showLoading();
            } else if (res.status == Resource.Status.ERROR) {
                binding.utilityMapStateView.showError(res.message, v -> viewModel.loadMapAndTransformers());
            } else if (res.status == Resource.Status.EMPTY) {
                binding.utilityMapStateView.showEmpty("No transformers", "No transformers registered in this jurisdiction.");
            } else if (res.status == Resource.Status.SUCCESS && res.data != null) {
                binding.utilityMapStateView.showContent();
                transformerAdapter.submitList(res.data);
                renderMapOverlays();
            }
        });

        viewModel.getHeatmapState().observe(getViewLifecycleOwner(), res -> {
            if (res != null && res.status == Resource.Status.SUCCESS) {
                renderMapOverlays();
            }
        });
    }

    private void renderMapOverlays() {
        if (googleMap == null) return;
        googleMap.clear();

        LatLng focusPoint = null;

        Resource<List<UtilityModels.TransformerItem>> txRes = viewModel.getTransformersState().getValue();
        if (txRes != null && txRes.data != null) {
            for (UtilityModels.TransformerItem t : txRes.data) {
                if (t.latitude == 0 && t.longitude == 0) continue;
                LatLng pos = new LatLng(t.latitude, t.longitude);
                if (focusPoint == null) focusPoint = pos;
                googleMap.addMarker(new MarkerOptions()
                        .position(pos)
                        .title(t.name != null ? t.name : t.serialNumber)
                        .snippet(String.format(Locale.US, "Load: %.0f%% (%.0f/%.0f kVA)",
                                t.loadPercent, t.currentLoad, t.capacity))
                        .icon(BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_GREEN)));
            }
        }

        Resource<List<UtilityModels.TheftHeatmapPoint>> hmRes = viewModel.getHeatmapState().getValue();
        if (hmRes != null && hmRes.data != null) {
            for (UtilityModels.TheftHeatmapPoint p : hmRes.data) {
                if (p.lat == null || p.lng == null) continue;
                LatLng pos = new LatLng(p.lat, p.lng);
                if (focusPoint == null) focusPoint = pos;
                boolean critical = "CRITICAL".equalsIgnoreCase(p.riskLevel) || "HIGH".equalsIgnoreCase(p.riskLevel);
                int stroke = critical ? Color.parseColor("#EF4444") : Color.parseColor("#F59E0B");
                int fill = critical ? Color.parseColor("#40EF4444") : Color.parseColor("#40F59E0B");

                googleMap.addCircle(new CircleOptions()
                        .center(pos)
                        .radius(250)
                        .strokeColor(stroke)
                        .strokeWidth(2f)
                        .fillColor(fill));

                googleMap.addMarker(new MarkerOptions()
                        .position(pos)
                        .title("Risk Node: " + (p.riskLevel != null ? p.riskLevel : "HIGH"))
                        .snippet(p.probability != null
                                ? String.format(Locale.US, "Anomaly Prob: %.0f%%", p.probability * 100)
                                : "")
                        .icon(BitmapDescriptorFactory.defaultMarker(
                                critical ? BitmapDescriptorFactory.HUE_RED : BitmapDescriptorFactory.HUE_ORANGE)));
            }
        }

        if (focusPoint != null) {
            googleMap.moveCamera(CameraUpdateFactory.newLatLngZoom(focusPoint, 12f));
        }
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        googleMap = null;
        binding = null;
    }
}

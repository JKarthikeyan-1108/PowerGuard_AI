package com.powerguard.app.ui.admin;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.ItemAdminDeviceBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class AdminDeviceAdapter extends RecyclerView.Adapter<AdminDeviceAdapter.ViewHolder> {

    public interface DeviceActionListener {
        void onRestart(@NonNull UtilityModels.MeterItem meter);
        void onViewLogs(@NonNull UtilityModels.MeterItem meter);
        void onToggleMaintenance(@NonNull UtilityModels.MeterItem meter, @NonNull String targetStatus);
    }

    private final List<UtilityModels.MeterItem> items = new ArrayList<>();
    private final DeviceActionListener listener;

    public AdminDeviceAdapter(@NonNull DeviceActionListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<UtilityModels.MeterItem> newItems) {
        List<UtilityModels.MeterItem> copy = new ArrayList<>(newItems);
        int oldSize = items.size();
        items.clear();
        if (oldSize > 0) {
            notifyItemRangeRemoved(0, oldSize);
        }
        items.addAll(copy);
        if (!copy.isEmpty()) {
            notifyItemRangeInserted(0, copy.size());
        }
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemAdminDeviceBinding binding = ItemAdminDeviceBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        UtilityModels.MeterItem m = items.get(position);
        Context ctx = holder.itemView.getContext();
        String status = m.status != null ? m.status.toUpperCase(Locale.ROOT) : "ACTIVE";
        boolean isMaintenance = "MAINTENANCE".equals(status);
        boolean issue = "TAMPERED".equals(status) || "FAULTY".equals(status);

        holder.binding.tvAdminDeviceSerial.setText(m.serialNumber != null ? m.serialNumber : m.id);
        holder.binding.tvAdminDeviceStatus.setText(status);
        holder.binding.tvAdminDeviceMeta.setText(ctx.getString(
                R.string.admin_device_meta_fmt,
                m.type != null ? m.type : "RESIDENTIAL",
                m.firmwareVersion != null ? m.firmwareVersion : "1.0.0"
        ));

        holder.binding.tvAdminDeviceStatus.setTextColor(ContextCompat.getColor(
                ctx, issue ? R.color.pg_status_critical : R.color.pg_energy_primary));
        holder.binding.tvAdminDeviceStatus.setBackgroundTintList(ColorStateList.valueOf(ContextCompat.getColor(
                ctx, issue ? R.color.pg_status_critical_bg : R.color.pg_energy_tint)));

        holder.binding.btnToggleMaintenance.setText(ctx.getString(
                isMaintenance ? R.string.admin_action_activate : R.string.admin_action_maintenance));
        holder.binding.btnRestartDevice.setOnClickListener(v -> listener.onRestart(m));
        holder.binding.btnDeviceLogs.setOnClickListener(v -> listener.onViewLogs(m));
        holder.binding.btnToggleMaintenance.setOnClickListener(v ->
                listener.onToggleMaintenance(m, isMaintenance ? "ACTIVE" : "MAINTENANCE"));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemAdminDeviceBinding binding;

        ViewHolder(ItemAdminDeviceBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}

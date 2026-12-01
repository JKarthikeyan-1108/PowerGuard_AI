package com.powerguard.app.ui.utility;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.ConsumerModels;
import com.powerguard.app.databinding.ItemUtilityAlertBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class UtilityAlertAdapter extends RecyclerView.Adapter<UtilityAlertAdapter.ViewHolder> {

    public interface AlertActionListener {
        void onUpdateStatus(@NonNull ConsumerModels.AlertItem alert, @NonNull String newStatus);
        void onCreateIncident(@NonNull ConsumerModels.AlertItem alert);
    }

    private final List<ConsumerModels.AlertItem> items = new ArrayList<>();
    private final AlertActionListener listener;

    public UtilityAlertAdapter(@NonNull AlertActionListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<ConsumerModels.AlertItem> newItems) {
        List<ConsumerModels.AlertItem> copy = new ArrayList<>(newItems);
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
        ItemUtilityAlertBinding binding = ItemUtilityAlertBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        ConsumerModels.AlertItem a = items.get(position);
        Context ctx = holder.itemView.getContext();

        String sev = a.severity != null ? a.severity.toUpperCase(Locale.ROOT) : "MEDIUM";
        holder.binding.tvAlertSeverity.setText(sev);
        holder.binding.tvAlertStatus.setText(a.status != null ? a.status : "NEW");
        holder.binding.tvAlertMeter.setText(a.meter != null && a.meter.getSerialNumber() != null
                ? a.meter.getSerialNumber() : (a.meterId != null ? a.meterId : "—"));
        holder.binding.tvAlertTitle.setText(a.title != null ? a.title : "Alert");
        holder.binding.tvAlertDesc.setText(a.description != null ? a.description : "");

        boolean critical = "CRITICAL".equals(sev) || "HIGH".equals(sev);
        holder.binding.tvAlertSeverity.setTextColor(ContextCompat.getColor(
                ctx, critical ? R.color.pg_status_critical : R.color.pg_status_warning));
        holder.binding.tvAlertSeverity.setBackgroundTintList(ColorStateList.valueOf(ContextCompat.getColor(
                ctx, critical ? R.color.pg_status_critical_bg : R.color.pg_status_warning_bg)));

        holder.binding.btnAlertInvestigate.setOnClickListener(v -> listener.onUpdateStatus(a, "INVESTIGATING"));
        holder.binding.btnAlertResolve.setOnClickListener(v -> listener.onUpdateStatus(a, "RESOLVED"));
        holder.binding.btnAlertEscalate.setOnClickListener(v -> listener.onCreateIncident(a));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemUtilityAlertBinding binding;

        ViewHolder(ItemUtilityAlertBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}

package com.powerguard.app.ui.admin;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.databinding.ItemAuditLogBinding;

import java.util.ArrayList;
import java.util.List;

public class AuditLogAdapter extends RecyclerView.Adapter<AuditLogAdapter.ViewHolder> {

    private final List<AdminModels.AuditLogItem> items = new ArrayList<>();

    public void submitList(@NonNull List<AdminModels.AuditLogItem> newItems) {
        List<AdminModels.AuditLogItem> copy = new ArrayList<>(newItems);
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
        ItemAuditLogBinding binding = ItemAuditLogBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        AdminModels.AuditLogItem log = items.get(position);
        Context ctx = holder.itemView.getContext();
        holder.binding.tvAuditAction.setText(ctx.getString(
                R.string.admin_audit_action_fmt,
                log.action != null ? log.action : "ACTION",
                log.resource != null ? log.resource : ""
        ));
        holder.binding.tvAuditTime.setText(log.timestamp != null && log.timestamp.length() >= 16
                ? log.timestamp.substring(0, 16).replace("T", " ") : "");
        String actor = log.user != null && log.user.getEmail() != null ? log.user.getEmail() : "system";
        holder.binding.tvAuditDetail.setText(log.ipAddress != null
                ? ctx.getString(R.string.admin_audit_ip_fmt, actor, log.ipAddress)
                : actor);
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemAuditLogBinding binding;

        ViewHolder(ItemAuditLogBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}

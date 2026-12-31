package io.github.pramodj99.tally;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import java.time.LocalDate;
import java.math.BigDecimal;
import org.json.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final int GREEN=0xff11684f, INK=0xff133c31, MUTED=0xff4c6c61, PAPER=0xfff1f7f2;
    private static final String ADDRESS=Api.SITE;
    private EditText amount, people, tip;
    private TextView answer, details;

    private int dp(int n) { return Math.round(n*getResources().getDisplayMetrics().density); }
    private GradientDrawable surface(int color,int radius) {
        GradientDrawable shape=new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        return shape;
    }
    private <T extends View> T place(LinearLayout parent,T child,int gap) {
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);
        p.topMargin=dp(gap);
        parent.addView(child,p);
        return child;
    }
    private TextView text(LinearLayout parent,String title,int size,int color,int gap) {
        TextView t=place(parent,new TextView(this),gap);
        t.setText(title);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setLineSpacing(dp(2),1f);
        if(size>=19) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    private LinearLayout panel(LinearLayout parent,int color) {
        LinearLayout box=place(parent,new LinearLayout(this),18);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20),dp(20),dp(20),dp(20));
        box.setBackground(surface(color,22));
        return box;
    }
    private Button button(LinearLayout parent,String label,int color,int foreground) {
        Button b=place(parent,new Button(this),16);
        b.setAllCaps(false);
        b.setText(label);
        b.setTextColor(foreground);
        b.setBackground(surface(color,14));
        b.setMinHeight(dp(52));
        b.setTextSize(16);
        return b;
    }
    private EditText input(LinearLayout parent,String label,String initial,boolean decimals,int id) {
        TextView title=text(parent,label,14,INK,15);
        EditText field=place(parent,new EditText(this),6);
        field.setId(id);
        title.setLabelFor(id);
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_NUMBER|(decimals?InputType.TYPE_NUMBER_FLAG_DECIMAL:0));
        field.setHint(decimals?"0.00":"2");
        field.setText(initial);
        field.setTextColor(INK);
        field.setHintTextColor(MUTED);
        field.setTextSize(18);
        field.setPadding(dp(14),dp(10),dp(14),dp(10));
        field.setMinHeight(dp(50));
        field.setBackground(surface(PAPER,12));
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(16)});
        return field;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView scroll=new ScrollView(this);
        scroll.setBackgroundColor(PAPER);
        scroll.setFillViewport(true);
        if (android.os.Build.VERSION.SDK_INT>=35) {
            scroll.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets bars=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return w;
            });
        }
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18),dp(18),dp(18),dp(30));
        scroll.addView(root,new ScrollView.LayoutParams(-1,-2));
        root.setFocusableInTouchMode(true);
        root.requestFocus();
        TextView brand=text(root,"  Tally",30,INK,6);
        brand.setGravity(Gravity.CENTER_VERTICAL);
        android.graphics.drawable.Drawable wallet=getDrawable(R.drawable.wallet);
        wallet.setBounds(0,0,dp(44),dp(44));
        brand.setCompoundDrawables(wallet,null,null,null);
        LinearLayout nav=place(root,new LinearLayout(this),18);
        nav.setOrientation(LinearLayout.HORIZONTAL);
        account=panel(root,0xffffffff);
        LinearLayout tools=place(root,new LinearLayout(this),0);
        tools.setOrientation(LinearLayout.VERTICAL);
        LinearLayout info=panel(root,0xffffffff);
        LinearLayout[] views={account,tools,info};
        String[] tabs={"Tracker","Tools","About"};
        Button[] buttons=new Button[3];
        for(int i=0;i<3;i++) {
            final int n=i;
            buttons[i]=button(nav,tabs[i],PAPER,INK);
            buttons[i].setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
            buttons[i].setOnClickListener(v->{
                for(int k=0;k<3;k++) {
                    views[k].setVisibility(n==k ? View.VISIBLE : View.GONE);
                    buttons[k].setBackground(surface(n==k ? GREEN : PAPER,16));
                    buttons[k].setTextColor(n==k ? 0xffffffff : INK);
                    buttons[k].setSelected(n==k);
                }
                getSystemService(InputMethodManager.class).hideSoftInputFromWindow(v.getWindowToken(),0);
            });
        }
        buttons[0].performClick();
        signIn("");
        text(info,"Privacy & support",22,INK,0);
        text(info,"Sign-in sends your email and password over HTTPS to Tally on Render. The session is held in memory. Sign out to clear it. Your browser signs in separately.",16,MUTED,12);
        text(info,"Saved expenses belong to your online account in Neon PostgreSQL. Tool inputs stay on your device. No advertising or analytics SDKs are included.",16,MUTED,14);
        text(info,"For account deletion or privacy questions, contact support from your registered email. Never send passwords or codes.",16,MUTED,14);
        text(info,"tallyhelpservice@gmail.com",16,GREEN,12).setTextIsSelectable(true);
        button(info,"Open my tracker  ↗",GREEN,0xffffffff).setOnClickListener(v->openTracker());
        LinearLayout card=panel(tools,0xffffffff);
        text(card,"Split a bill",22,INK,0);
        text(card,"Works offline. Nothing is saved to your account.",14,MUTED,4);
        amount=input(card,"Bill amount (INR)","",true,101);
        people=input(card,"People (1–100)","2",false,102);
        tip=input(card,"Tip % (optional)","",true,103);
        button(card,"Calculate shares",GREEN,0xffffffff).setOnClickListener(v->calculate());
        answer=text(card,"",22,GREEN,12);
        answer.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        details=text(card,"",14,MUTED,3);
        answer.setVisibility(View.GONE);
        details.setVisibility(View.GONE);
        android.text.TextWatcher clear=new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s,int i,int c,int a) {}
            public void onTextChanged(CharSequence s,int i,int b,int c) {
                answer.setVisibility(View.GONE);
                details.setVisibility(View.GONE);
            }
            public void afterTextChanged(android.text.Editable s) {}
        };
        for(EditText f:new EditText[]{amount,people,tip}) f.addTextChangedListener(clear);
        LinearLayout plan=panel(tools,0xffffffff);
        text(plan,"Daily spending plan",21,INK,0);
        EditText budget=input(plan,"Budget (INR)","",true,104);
        EditText spent=input(plan,"Already spent (INR)","",true,105);
        EditText days=input(plan,"Days left","7",false,106);
        TextView result=text(plan,"",20,GREEN,10);
        result.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        android.text.TextWatcher edits=new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s,int i,int c,int a) {}
            public void onTextChanged(CharSequence s,int i,int b,int c) { result.setText(""); }
            public void afterTextChanged(android.text.Editable s) {}
        };
        for(EditText field:new EditText[]{budget,spent,days}) field.addTextChangedListener(edits);
        button(plan,"Calculate daily limit",GREEN,0xffffffff).setOnClickListener(v->{
            try {
                long left=paise(budget)-paise(spent);
                int count=Integer.parseInt(value(days));
                if(count<1||count>366) throw new IllegalArgumentException();
                result.setText(left<0 ? "Over by "+Bill.money(-left) : Bill.money(left/count)+" per day");
            } catch(IllegalArgumentException e) { result.setText("Enter both amounts and 1 to 366 days."); }
        });
        setContentView(scroll);
    }

    private LinearLayout account;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private String token, currency;
    private TextView amountLabel;
    private Button primary,refresh,exit;
    private TextView status,summary;
    private boolean busy;
    private static String value(EditText e) { return e.getText().toString().trim(); }
    private long paise(EditText e) {
        String amount=value(e);
        if(!amount.matches("[0-9]{1,9}([.][0-9]{1,2})?")) throw new IllegalArgumentException();
        return new BigDecimal(amount).movePointRight(2).longValueExact();
    }
    private EditText field(String label,int type,int length) {
        TextView caption=text(account,label,14,INK,12);
        EditText e=place(account,new EditText(this),5);
        e.setId(View.generateViewId());
        caption.setLabelFor(e.getId());
        if(label.equals("Amount")) amountLabel=caption;
        e.setInputType(type);
        e.setTextSize(17);
        e.setTextColor(INK);
        e.setSaveEnabled(false);
        e.setMinHeight(dp(50));
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(length)});
        return e;
    }
    private void signIn(String message) {
        token=null; currency=null; amountLabel=null;
        refresh=exit=null;
        account.removeAllViews();
        text(account,"Your month in focus",23,INK,0);
        text(account,"Sign in with an existing Tally account. For Google sign-in or password help, open the full tracker.",15,MUTED,6);
        EditText email=field("Email",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,254);
        EditText pass=field("Password",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD,72);
        primary=button(account,"Sign in",GREEN,0xffffffff);
        status=text(account,message,15,INK,12);
        button(account,"Full tracker in browser  ↗",PAPER,INK).setOnClickListener(v->openTracker());
        primary.setOnClickListener(v->{
            String user=value(email),password=pass.getText().toString();
            if(user.isEmpty()||password.isEmpty()) { status.setText("Enter your email and password."); return; }
            pass.setText("");
            request(false,()->{
                String key=Api.send("auth/login",null,new JSONObject().put("email",user).put("password",password)).getString("token");
                if(key.isEmpty()) throw new Api.Failure(401);
                return ()->{ token=key; dashboard(); load(""); };
            });
        });
    }
    private interface Task { Runnable run() throws Exception; }
    private void enable(boolean active) {
        busy=!active;
        primary.setEnabled(active && (token==null || currency!=null));
        if(refresh!=null) { refresh.setEnabled(active); exit.setEnabled(active); }
    }
    private void request(boolean saving, Task job) {
        if(busy) return;
        enable(false);
        status.setText(saving ? "Saving expense..." : "Connecting to Tally...");
        worker.execute(()->{
            try {
                Runnable done=job.run();
                runOnUiThread(()->{ if(!isDestroyed()&&!isFinishing()) { enable(true); done.run(); } });
            } catch(Exception e) {
                int code=e instanceof Api.Failure ? ((Api.Failure)e).code : 0;
                runOnUiThread(()->{
                    if(isDestroyed()||isFinishing()) return;
                    enable(true);
                    if(code==401 || code==403) signIn("Sign in again. Check your email and password.");
                    else if(code>=400 && code<500) status.setText("Request declined. Check your details and try later.");
                    else status.setText(saving ? "Save unconfirmed. Check your tracker before retrying." :
                            "Could not reach Tally. Check your connection and try again.");
                });
            }
        });
    }
    private void dashboard() {
        account.removeAllViews();
        text(account,"Month through today",21,INK,0);
        summary=text(account,"",18,GREEN,10);
        refresh=button(account,"Refresh totals",PAPER,INK);
        refresh.setOnClickListener(v->load(""));
        text(account,"Record an expense today",19,INK,18);
        EditText title=field("What did you buy?",InputType.TYPE_CLASS_TEXT,120);
        EditText cost=field("Amount",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL,14);
        String[] labels={"FOOD","TRANSPORT","UTILITIES","ENTERTAINMENT","HEALTHCARE","SHOPPING","OTHER"};
        Spinner category=place(account,new Spinner(this),8);
        category.setMinimumHeight(dp(48));
        category.setContentDescription("Category");
        category.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,labels));
        primary=button(account,"Save expense",GREEN,0xffffffff);
        status=text(account,"",15,INK,10);
        exit=button(account,"Sign out",PAPER,INK);
        exit.setOnClickListener(v->signIn(""));
        primary.setOnClickListener(v->{
            String name=value(title),label=labels[category.getSelectedItemPosition()],key=token;
            String entered=value(cost); long price;
            try {
                price=paise(cost);
                if(price<=0||name.isEmpty()) throw new IllegalArgumentException();
            } catch(IllegalArgumentException e) {
                status.setText("Enter a title and a positive amount with up to two decimal places."); return;
            }
            String date=LocalDate.now().toString();
            request(true,()->{
                Api.send("expenses",key,new JSONObject().put("title",name).put("amount",BigDecimal.valueOf(price,2))
                        .put("category",label).put("expenseDate",date));
                return ()->{
                    if(name.equals(value(title)) && entered.equals(value(cost))) {
                        title.setText(""); cost.setText("");
                    }
                    Toast.makeText(this,"Expense saved",Toast.LENGTH_LONG).show();
                    load("Expense saved.");
                };
            });
        });
    }
    private void load(String message) {
        LocalDate end=LocalDate.now();
        String key=token;
        summary.setText("");
        currency=null;
        amountLabel.setText("Amount");
        request(false,()->{
            JSONObject report=Api.send("finance/assistant/checkup",key,null);
            String unit=report.getString("currency");
            if(!unit.equals("INR") && !unit.equals("USD")) throw new IllegalArgumentException();
            String symbol=unit.equals("INR") ? "₹" : "$";
            JSONObject data=Api.send("expenses/summary?startDate="+end.withDayOfMonth(1)+"&endDate="+end,key,null);
            StringBuilder s=new StringBuilder(symbol+data.getString("total")+"  •  "+data.getLong("count")+" expenses");
            JSONArray categories=data.getJSONArray("categories");
            for(int i=0;i<categories.length();i++){
                JSONObject row=categories.getJSONObject(i);
                s.append("\n").append(row.isNull("customCategory") ? row.getString("category") : row.getString("customCategory"))
                 .append("   ").append(symbol).append(row.getString("amount"));
            }
            s.append("\n\nLast 7 days   ").append(symbol).append(report.getString("week"))
             .append("\nPrevious 7 days   ").append(symbol).append(report.getString("priorWeek"));
            return ()->{
                currency=unit;
                amountLabel.setText("Amount ("+unit+")");
                primary.setEnabled(true);
                summary.setText(s.toString());status.setText(message);
            };
        });
    }
    @Override protected void onDestroy() {
        token=null;
        worker.shutdownNow();
        super.onDestroy();
    }
    private void openTracker() {
        // A browser owns the session and all Web APIs. No embedded WebView or token bridge.
        Intent view=new Intent(Intent.ACTION_VIEW,Uri.parse(ADDRESS));
        Bundle extras=new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION",null);
        view.putExtras(extras);
        view.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR",GREEN);
        try { startActivity(view); }
        catch(ActivityNotFoundException notFound) {
            Toast.makeText(this,"Install a browser to open Tally.",Toast.LENGTH_LONG).show();
        }
    }

    private void calculate() {
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(amount.getWindowToken(),0);
        String pct=tip.getText().toString().trim();
        try {
            Bill b=new Bill(amount.getText().toString().trim().replace(',','.'),people.getText().toString().trim(),
                    pct.isEmpty()?"0":pct.replace(',','.'));
            answer.setVisibility(View.VISIBLE);
            answer.setText(b.result());
            details.setVisibility(View.VISIBLE);
            details.setText("Total with tip: "+Bill.money(b.total));
            details.post(()->details.requestRectangleOnScreen(new android.graphics.Rect(0,0,details.getWidth(),details.getHeight()+dp(12))));
        } catch(IllegalArgumentException invalid) {
            Toast.makeText(this,"Check the positive amount, number of people and tip (0–100%). Use at most two decimal places.",Toast.LENGTH_LONG).show();
        }
    }
}
